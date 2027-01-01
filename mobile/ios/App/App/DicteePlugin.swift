import AVFoundation
import Capacitor
import UIKit
#if canImport(TinyASR)
import TinyASR
#endif

/// Pont Capacitor de l'application. La dictee n'est enregistree que si TinyASR est present a la compilation
/// (configuration Debug, apres scripts/linux/fetch_modele_dictee.sh ios) ; sinon le client masque « Dicter ».
class PontViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        #if canImport(TinyASR)
        bridge?.registerPluginInstance(DicteePlugin())
        #endif
    }
}

#if canImport(TinyASR)
/// Dictee vocale hors ligne (TinyASR, A8) : meme contrat que DicteePlugin.kt, aucun audio ne quitte le telephone.
@objc(DicteePlugin)
class DicteePlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "DicteePlugin"
    let jsName = "Dictee"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "disponible", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "demarrer", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "arreter", returnType: CAPPluginReturnPromise),
    ]

    // Toujours lu et modifie sur le fil principal.
    private var ecoute: Ecoute?

    private static func fichier(_ nom: String) -> String? {
        Bundle.main.path(forResource: nom, ofType: nil, inDirectory: "dictee")
    }

    override func load() {
        let centre = NotificationCenter.default
        centre.addObserver(self, selector: #selector(interrompre), name: UIApplication.didEnterBackgroundNotification, object: nil)
        centre.addObserver(self, selector: #selector(sessionInterrompue), name: AVAudioSession.interruptionNotification, object: nil)
    }

    @objc func disponible(_ call: CAPPluginCall) {
        let modele = Self.fichier("modele.tzf") != nil && Self.fichier("vad.onnx") != nil
        call.resolve(["disponible": modele && AVAudioSession.sharedInstance().isInputAvailable])
    }

    @objc func demarrer(_ call: CAPPluginCall) {
        guard let modele = Self.fichier("modele.tzf"), let vad = Self.fichier("vad.onnx") else {
            call.reject("Modele de dictee absent", "MODELE_ABSENT")
            return
        }
        // Separateur « , » suivi d'une espace : sans l'espace, tinyasr ignore le lexique.
        let lexique = (call.getArray("lexique") ?? [])
            .map { "\($0)".replacingOccurrences(of: ",", with: " ").trimmingCharacters(in: .whitespaces) }
            .filter { !$0.isEmpty }.joined(separator: ", ")
        AVAudioSession.sharedInstance().requestRecordPermission { accorde in
            DispatchQueue.main.async {
                guard accorde else {
                    call.reject("Permission micro refusee", "PERMISSION_REFUSEE")
                    return
                }
                guard self.ecoute == nil else {
                    call.resolve()
                    return
                }
                let nouvelle = Ecoute(modele: modele, vad: vad, lexique: lexique) { [weak self] nom, donnees in
                    self?.notifyListeners(nom, data: donnees)
                }
                nouvelle.surFin = { [weak self, weak nouvelle] in
                    if self?.ecoute === nouvelle { self?.ecoute = nil }
                }
                do {
                    try nouvelle.demarrer()
                    self.ecoute = nouvelle
                    call.resolve()
                } catch {
                    call.reject("Micro indisponible : \(error.localizedDescription)", "MICRO_INDISPONIBLE")
                }
            }
        }
    }

    @objc func arreter(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let ecoute = self.ecoute else {
                call.resolve(["texte": ""])
                return
            }
            ecoute.arreter { texte, erreur in
                if let erreur, texte.isEmpty { call.reject("Dictee impossible : \(erreur)", "ECHEC") } else { call.resolve(["texte": texte]) }
            }
        }
    }

    // En arriere-plan ou pendant un appel : micro et modele rendus, sans texte final.
    @objc private func interrompre() {
        DispatchQueue.main.async {
            guard let ecoute = self.ecoute, ecoute.annuler() else { return }
            self.notifyListeners("erreur", data: ["code": "INTERROMPU"])
        }
    }

    @objc private func sessionInterrompue(_ note: Notification) {
        let type = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt
        if type == AVAudioSession.InterruptionType.began.rawValue { interrompre() }
    }
}

/// Une dictee : capture sur le fil principal et le fil audio, transcription dans une file serie.
/// La file garde ce qui est dit pendant le chargement du modele.
private final class Ecoute {
    private static let frequence = 16000.0
    // Micro muet : aucun echantillon au-dela de -60 dB pendant 4 s. Une piece calme depasse ce niveau.
    private static let niveauMuet: Float = 0.001
    private static let dureeMuet = Int(4 * frequence)

    var surFin: (() -> Void)?

    private let chemins: (modele: String, vad: String)
    private let lexique: String
    private let emettre: (String, [String: Any]) -> Void
    private let moteur = AVAudioEngine()
    private let file = DispatchQueue(label: "fr.beevarium.dictee", qos: .userInitiated)
    private var observateur: NSObjectProtocol?
    private var enEcoute = false
    private var arretDemande = false

    // Utilises seulement dans `file`.
    private var modele: OpaquePointer?
    private var session: OpaquePointer?
    private var texte = TexteDictee()
    private var affiche = ""
    private var erreur: String?
    private var annulee = false
    private var sansSon = 0
    private var muet = false

    init(modele: String, vad: String, lexique: String, emettre: @escaping (String, [String: Any]) -> Void) {
        chemins = (modele, vad)
        self.lexique = lexique
        self.emettre = emettre
    }

    func demarrer() throws {
        let audio = AVAudioSession.sharedInstance()
        do {
            try audio.setCategory(.record, mode: .default)
            try audio.setActive(true)
            enEcoute = true
            // Mains prises au rucher : l'ecran ne doit pas se verrouiller, cela couperait la dictee.
            UIApplication.shared.isIdleTimerDisabled = true
            try brancher()
        } catch {
            fermerMicro()
            throw error
        }
        // Casque branche ou debranche : le format du micro change et le moteur s'arrete.
        observateur = NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: moteur, queue: .main) { [weak self] _ in
            guard let self, self.enEcoute, !self.moteur.isRunning else { return }
            do { try self.brancher() } catch {
                if self.annuler() { self.emettre("erreur", ["code": "ECHEC", "message": error.localizedDescription]) }
            }
        }
        file.async { self.ouvrir() }
    }

    private func brancher() throws {
        let entree = moteur.inputNode
        entree.removeTap(onBus: 0)
        let source = entree.outputFormat(forBus: 0)
        guard source.sampleRate > 0, source.channelCount > 0,
              let cible = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: Self.frequence, channels: 1, interleaved: false),
              let convertisseur = AVAudioConverter(from: source, to: cible)
        else { throw NSError(domain: "Dictee", code: 1, userInfo: [NSLocalizedDescriptionKey: "aucune entree audio"]) }
        entree.installTap(onBus: 0, bufferSize: AVAudioFrameCount(source.sampleRate / 10), format: source) { [weak self] tampon, _ in
            guard let self, let pcm = Self.convertir(tampon, avec: convertisseur, vers: cible) else { return }
            self.file.async { self.pousser(pcm) }
        }
        moteur.prepare()
        try moteur.start()
    }

    private static func convertir(_ tampon: AVAudioPCMBuffer, avec convertisseur: AVAudioConverter, vers cible: AVAudioFormat) -> [Float]? {
        let capacite = AVAudioFrameCount(Double(tampon.frameLength) * cible.sampleRate / tampon.format.sampleRate) + 32
        guard let sortie = AVAudioPCMBuffer(pcmFormat: cible, frameCapacity: capacite) else { return nil }
        var fourni = false
        let etat = convertisseur.convert(to: sortie, error: nil) { _, statut in
            statut.pointee = fourni ? .noDataNow : .haveData
            defer { fourni = true }
            return fourni ? nil : tampon
        }
        guard etat != .error, sortie.frameLength > 0, let canal = sortie.floatChannelData?[0] else { return nil }
        return Array(UnsafeBufferPointer(start: canal, count: Int(sortie.frameLength)))
    }

    private func fermerMicro() {
        enEcoute = false
        UIApplication.shared.isIdleTimerDisabled = false
        if let observateur { NotificationCenter.default.removeObserver(observateur) }
        observateur = nil
        moteur.inputNode.removeTap(onBus: 0)
        moteur.stop()
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }

    /// `rendre` recoit le texte final, et l'erreur eventuelle ; le texte deja reconnu survit a une erreur.
    func arreter(_ rendre: @escaping (String, String?) -> Void) {
        if arretDemande { rendre("", nil); return }
        arretDemande = true
        fermerMicro()
        file.async {
            if let session = self.session { self.appliquer(tinyasr_session_finish(session)) }
            self.liberer()
            let (final, erreur) = (self.texte.description, self.erreur)
            DispatchQueue.main.async { self.surFin?(); rendre(final, erreur) }
        }
    }

    /// Vrai si la dictee etait encore a l'ecoute ; un arret deja demande va, lui, jusqu'au texte final.
    func annuler() -> Bool {
        if arretDemande { return false }
        arretDemande = true
        fermerMicro()
        file.async { self.annulee = true; self.liberer() }
        surFin?()
        return true
    }

    private func ouvrir() {
        var err = [CChar](repeating: 0, count: 512)
        modele = tinyasr_load_file(chemins.modele, chemins.vad, &err, err.count)
        guard let modele else { echouer(String(cString: err)); return }
        var coeurs: Int32 = 0
        var taille = MemoryLayout<Int32>.size
        sysctlbyname("hw.perflevel0.physicalcpu", &coeurs, &taille, nil, 0)
        tinyasr_set_threads(modele, UInt32(min(max(coeurs, 1), 4)))
        session = tinyasr_session_new(modele, "fr", nil, 0, 0, &err, err.count)
        guard let session else { echouer(String(cString: err)); return }
        // En « titre » (priorite maximale), poids par defaut : un poids plus fort degrade le resultat (essai 2026-12-22).
        if !lexique.isEmpty { tinyasr_session_set_context(session, lexique, nil, nil, 0) }
    }

    private func echouer(_ message: String) {
        erreur = message
        liberer()
        DispatchQueue.main.async {
            if self.annuler() { self.emettre("erreur", ["code": "ECHEC", "message": message]) }
        }
    }

    private func pousser(_ pcm: [Float]) {
        guard !annulee, let session else { return }
        surveillerSilence(pcm)
        appliquer(tinyasr_session_push(session, pcm, pcm.count))
        let actuel = texte.description
        if actuel != affiche {
            affiche = actuel
            emettre("partiel", ["texte": actuel])
        }
    }

    private func surveillerSilence(_ pcm: [Float]) {
        sansSon = pcm.contains { abs($0) > Self.niveauMuet } ? 0 : sansSon + pcm.count
        if muet != (sansSon >= Self.dureeMuet) {
            muet.toggle()
            emettre("silence", ["muet": muet])
        }
    }

    private func appliquer(_ json: UnsafePointer<CChar>?) {
        if let json { texte.appliquer(String(cString: json)) }
    }

    private func liberer() {
        tinyasr_session_free(session)
        tinyasr_free(modele)
        session = nil
        modele = nil
    }
}

/// Assemble le texte a partir des evenements JSON de tinyasr : mots definitifs, puis mots encore provisoires.
private struct TexteDictee: CustomStringConvertible {
    private struct Mot: Decodable { let text: String }
    private struct Evenement: Decodable { let type: String; let words, open, tail: [Mot]? }

    private var definitifs: [String] = []
    private var provisoires: [String] = []

    mutating func appliquer(_ json: String) {
        for e in (try? JSONDecoder().decode([Evenement].self, from: Data(json.utf8))) ?? [] {
            let mots = (e.words ?? []).map(\.text)
            switch e.type {
            case "commit": definitifs += mots; provisoires = []
            case "replace": definitifs = mots; provisoires = []
            case "partial": provisoires = ((e.open ?? []) + (e.tail ?? [])).map(\.text)
            default: break
            }
        }
    }

    var description: String { (definitifs + provisoires).joined(separator: " ") }
}
#endif
