package fr.beevarium.app

import android.content.res.AssetManager
import org.json.JSONArray

/** Acces a libtinyasr (cpp/dictee_jni.c). Toutes les fonctions d'une dictee s'appellent depuis le meme fil. */
object TinyAsr {
    /** Taille maximale d'un bloc audio (100 ms a 16 kHz), aussi codee dans dictee_jni.c. */
    const val BLOC = 1600

    /** Faux si la bibliotheque manque (build sans fetch_modele_dictee.sh, architecture non prevue). */
    val chargee: Boolean = try {
        System.loadLibrary("beevarium_dictee")
        true
    } catch (e: UnsatisfiedLinkError) {
        false
    }

    external fun ouvrir(assets: AssetManager, modele: String, vad: String, lexique: ByteArray): Long
    external fun pousser(dictee: Long, pcm: ShortArray): ByteArray
    external fun terminer(dictee: Long): ByteArray
    external fun liberer(dictee: Long)
}

/** Assemble le texte a partir des evenements JSON de tinyasr : mots definitifs, puis mots encore provisoires. */
class TexteDictee {
    private val definitifs = ArrayList<String>()
    private var provisoires: List<String> = emptyList()

    fun appliquer(json: ByteArray) {
        val evenements = JSONArray(String(json, Charsets.UTF_8))
        for (i in 0 until evenements.length()) {
            val e = evenements.getJSONObject(i)
            when (e.optString("type")) {
                "commit" -> { definitifs += mots(e.optJSONArray("words")); provisoires = emptyList() }
                "replace" -> { definitifs.clear(); definitifs += mots(e.optJSONArray("words")); provisoires = emptyList() }
                "partial" -> provisoires = mots(e.optJSONArray("open")) + mots(e.optJSONArray("tail"))
            }
        }
    }

    private fun mots(liste: JSONArray?): List<String> =
        if (liste == null) emptyList() else (0 until liste.length()).map { liste.getJSONObject(it).getString("text") }

    override fun toString() = (definitifs + provisoires).joinToString(" ").trim()
}
