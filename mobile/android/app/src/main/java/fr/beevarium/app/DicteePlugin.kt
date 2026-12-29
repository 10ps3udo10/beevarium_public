package fr.beevarium.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.pm.PackageManager
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.view.WindowManager
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import java.util.concurrent.LinkedBlockingQueue
import kotlin.math.abs

/**
 * Dictee vocale hors ligne (TinyASR, A8) : aucun audio ne quitte le telephone.
 * Bibliotheque et modele sont prepares par scripts/linux/fetch_modele_dictee.sh (non versionnes).
 */
@CapacitorPlugin(
    name = "Dictee",
    permissions = [Permission(strings = [Manifest.permission.RECORD_AUDIO], alias = "micro")]
)
class DicteePlugin : Plugin() {
    companion object {
        private const val MODELE = "dictee/modele.tzf"
        private const val VAD = "dictee/vad.onnx"
        private const val FREQUENCE = 16000

        // Micro muet : aucun echantillon au-dela de -60 dB pendant 4 s. Une piece calme depasse ce niveau.
        private const val NIVEAU_MUET = 33
        private const val DUREE_MUET = 4 * FREQUENCE
    }

    private var ecoute: Ecoute? = null

    private fun modelePresent() = TinyAsr.chargee && try {
        listOf(MODELE, VAD).forEach { context.assets.open(it).close() }
        true
    } catch (e: Exception) {
        false
    }

    private fun microDisponible() = context.packageManager.hasSystemFeature(PackageManager.FEATURE_MICROPHONE)

    @PluginMethod
    fun disponible(call: PluginCall) {
        call.resolve(JSObject().put("disponible", modelePresent() && microDisponible()))
    }

    /** `lexique` (facultatif) : mots a privilegier (vocabulaire apicole, noms des ruchers). */
    @PluginMethod
    fun demarrer(call: PluginCall) {
        if (!modelePresent()) {
            call.reject("Modele de dictee absent", "MODELE_ABSENT")
            return
        }
        if (getPermissionState("micro") != PermissionState.GRANTED) {
            requestPermissionForAlias("micro", call, "apresPermission")
            return
        }
        lancer(call)
    }

    @PermissionCallback
    private fun apresPermission(call: PluginCall) {
        if (getPermissionState("micro") == PermissionState.GRANTED) lancer(call)
        else call.reject("Permission micro refusee", "PERMISSION_REFUSEE")
    }

    // Separateur « , » suivi d'une espace : sans l'espace, tinyasr ignore le lexique.
    private fun lexique(call: PluginCall): ByteArray {
        val mots = call.getArray("lexique")?.toList<Any>().orEmpty()
        return mots.map { it.toString().replace(',', ' ').trim() }.filter { it.isNotEmpty() }
            .joinToString(", ").toByteArray(Charsets.UTF_8)
    }

    @SuppressLint("MissingPermission")
    @Synchronized
    private fun lancer(call: PluginCall) {
        if (ecoute != null) {
            call.resolve()
            return
        }
        try {
            val taille = maxOf(AudioRecord.getMinBufferSize(FREQUENCE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT), FREQUENCE)
            val audio = AudioRecord(MediaRecorder.AudioSource.MIC, FREQUENCE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, taille)
            if (audio.state != AudioRecord.STATE_INITIALIZED) {
                audio.release()
                call.reject("Micro indisponible", "MICRO_INDISPONIBLE")
                return
            }
            ecoute = Ecoute(audio, lexique(call)).also { it.demarrer() }
            call.resolve()
        } catch (e: Exception) {
            call.reject("Dictee impossible : ${e.message}", "ECHEC")
        }
    }

    @PluginMethod
    @Synchronized
    fun arreter(call: PluginCall) {
        val e = ecoute
        if (e == null) call.resolve(JSObject().put("texte", "")) else e.arreter(call)
    }

    // Mains prises au rucher : l'ecran ne doit pas se verrouiller, cela couperait la dictee.
    private fun garderEcran(allume: Boolean) = activity.runOnUiThread {
        val option = WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
        if (allume) activity.window.addFlags(option) else activity.window.clearFlags(option)
    }

    @Synchronized
    private fun oublier(e: Ecoute) { if (ecoute === e) ecoute = null }

    private fun signalerErreur(code: String, message: String?) {
        notifyListeners("erreur", JSObject().put("code", code).put("message", message))
    }

    // En arriere-plan ou a la fermeture : micro et modele rendus, sans texte final.
    override fun handleOnPause() {
        val e = synchronized(this) { ecoute } ?: return
        if (e.annuler()) signalerErreur("INTERROMPU", null)
    }

    override fun handleOnDestroy() { synchronized(this) { ecoute }?.annuler() }

    /**
     * Une dictee : un fil capture le micro (16 kHz mono 16 bits), l'autre charge le modele puis transcrit.
     * La file entre les deux garde ce qui est dit pendant le chargement ou si le telephone est lent.
     */
    private inner class Ecoute(private val audio: AudioRecord, private val lexique: ByteArray) {
        private val file = LinkedBlockingQueue<ShortArray>()
        private val fin = ShortArray(0)
        private var appelArret: PluginCall? = null
        private var texteFinal: String? = null

        @Volatile private var capture = true
        @Volatile private var annulee = false

        fun demarrer() {
            try {
                audio.startRecording()
            } catch (e: Exception) {
                audio.release()
                throw e
            }
            garderEcran(true)
            Thread({ capturer() }, "dictee-micro").start()
            Thread({ transcrire() }, "dictee-texte").start()
        }

        @Synchronized
        fun arreter(call: PluginCall) {
            capture = false
            val pret = texteFinal
            if (pret != null) call.resolve(JSObject().put("texte", pret)) else appelArret = call
        }

        /** Vrai si la dictee etait encore a l'ecoute ; un arret deja demande va, lui, jusqu'au texte final. */
        @Synchronized
        fun annuler(): Boolean {
            if (appelArret != null || annulee) return false
            annulee = true
            capture = false
            return true
        }

        private fun capturer() {
            try {
                val tampon = ShortArray(TinyAsr.BLOC)
                var sansSon = 0
                var muet = false
                while (capture) {
                    val n = audio.read(tampon, 0, tampon.size)
                    if (n < 0) break
                    if (n == 0) continue
                    file.put(tampon.copyOf(n))
                    sansSon = if ((0 until n).any { abs(tampon[it].toInt()) > NIVEAU_MUET }) 0 else sansSon + n
                    if (muet != (sansSon >= DUREE_MUET)) {
                        muet = !muet
                        notifyListeners("silence", JSObject().put("muet", muet))
                    }
                }
            } finally {
                try { audio.stop() } catch (e: Exception) {}
                audio.release()
                garderEcran(false)
                file.put(fin)
            }
        }

        private fun transcrire() {
            val texte = TexteDictee()
            var erreur: Throwable? = null
            var dictee = 0L
            try {
                dictee = TinyAsr.ouvrir(context.assets, MODELE, VAD, lexique)
                var affiche = ""
                while (!annulee) {
                    val bloc = file.take()
                    if (bloc.isEmpty()) break
                    texte.appliquer(TinyAsr.pousser(dictee, bloc))
                    val actuel = texte.toString()
                    if (actuel != affiche) {
                        affiche = actuel
                        notifyListeners("partiel", JSObject().put("texte", actuel))
                    }
                }
                if (!annulee) texte.appliquer(TinyAsr.terminer(dictee))
            } catch (e: Exception) {
                erreur = e
            } finally {
                capture = false
                if (dictee != 0L) TinyAsr.liberer(dictee)
            }
            conclure(texte.toString(), erreur)
        }

        // Apres une erreur, le texte deja reconnu reste rendu a l'arret.
        private fun conclure(texte: String, erreur: Throwable?) {
            oublier(this)
            val appel = synchronized(this) { texteFinal = texte; appelArret.also { appelArret = null } }
            if (appel != null) {
                if (erreur != null && texte.isEmpty()) appel.reject("Dictee impossible : ${erreur.message}", "ECHEC")
                else appel.resolve(JSObject().put("texte", texte))
            } else if (erreur != null && !annulee) {
                signalerErreur("ECHEC", erreur.message)
            }
        }
    }
}
