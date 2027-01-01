from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, StringConstraints, computed_field, field_validator, model_validator


def _texte_ou_none(valeur):
    """Strip ; chaine vide -> None."""
    if isinstance(valeur, str):
        valeur = valeur.strip()
        return valeur or None
    return valeur


class UserBase(BaseModel):
    email: EmailStr
    prenom: Optional[str] = None


class UserCreate(UserBase):
    password: str = Field(min_length=12, max_length=255)
    is_premium: bool = False

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "email": "toi@example.com",
                    "prenom": "Paul",
                    "password": "motdepasse123",
                    "is_premium": False,
                }
            ]
        }
    )


class UserResponse(UserBase):
    id: UUID
    auth_provider: str
    is_premium: bool
    created_at: datetime
    tag_favorites: list[str] = Field(default_factory=list)
    is_admin: bool = False
    mfa_enabled: bool = False
    nom_exploitation: Optional[str] = None
    adresse: Optional[str] = None
    code_postal: Optional[str] = None
    commune: Optional[str] = None
    telephone: Optional[str] = None
    napi: Optional[str] = None
    siret: Optional[str] = None
    langue: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class AppareilPushPayload(BaseModel):
    plateforme: Literal["android", "ios"]
    jeton: str = Field(min_length=20, max_length=4096)


class AppareilPushRetrait(BaseModel):
    jeton: str = Field(min_length=1, max_length=4096)


class UserUpdate(BaseModel):
    prenom: Optional[str] = Field(default=None, max_length=100)
    tag_favorites: Optional[list[str]] = Field(default=None, max_length=40)
    nom_exploitation: Optional[str] = Field(default=None, max_length=150)
    adresse: Optional[str] = Field(default=None, max_length=200)
    code_postal: Optional[str] = Field(default=None, max_length=10)
    commune: Optional[str] = Field(default=None, max_length=100)
    telephone: Optional[str] = Field(default=None, max_length=30)
    napi: Optional[str] = Field(default=None, max_length=30)
    siret: Optional[str] = None

    @field_validator("nom_exploitation", "adresse", "code_postal", "commune", "telephone", "napi", mode="after")
    @classmethod
    def _normaliser_texte(cls, valeur):
        return _texte_ou_none(valeur)

    @field_validator("siret", mode="after")
    @classmethod
    def _normaliser_siret(cls, valeur):
        valeur = _texte_ou_none(valeur)
        if valeur is None:
            return None
        valeur = valeur.replace(" ", "").replace(".", "")
        if not (len(valeur) == 14 and valeur.isascii() and valeur.isdigit()):
            raise ValueError("Le SIRET doit comporter 14 chiffres")
        return valeur


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=12, max_length=255)

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "email": "toi@example.com",
                    "password": "motdepasse123",
                }
            ]
        }
    )


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class AuthResponse(BaseModel):
    # Connexion en deux etapes : mfa_required=True, sans access_token ni user (routes en exclude_none).
    access_token: Optional[str] = None
    token_type: str = "bearer"
    user: Optional[UserResponse] = None
    mfa_required: Optional[bool] = None
    mfa_token: Optional[str] = None


class MfaPasswordRequest(BaseModel):
    password: str = Field(min_length=1, max_length=255)


class MfaCodeRequest(BaseModel):
    code: str = Field(min_length=1, max_length=32)


class MfaDisableRequest(BaseModel):
    password: str = Field(min_length=1, max_length=255)
    code: str = Field(min_length=1, max_length=32)


class MfaSetupResponse(BaseModel):
    secret: str
    otpauth_uri: str


class MfaEnableResponse(BaseModel):
    recovery_codes: list[str]
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class MfaLoginRequest(BaseModel):
    mfa_token: str = Field(min_length=1, max_length=2000)
    code: str = Field(min_length=1, max_length=32)


class AdminFeedbackResponse(BaseModel):
    id: UUID
    email: str
    category: str
    message: str
    context: Optional[str] = None
    created_at: datetime
    traite_le: Optional[datetime] = None
    note_traitement: Optional[str] = None


class AdminFeedbackTraiterRequest(BaseModel):
    note: Optional[str] = Field(default=None, max_length=255)


class AdminStatsResponse(BaseModel):
    comptes: int
    comptes_actifs_30j: int
    visites_30j: int


class LogoutResponse(BaseModel):
    message: str


class AccountDeleteRequest(BaseModel):
    password: str = Field(min_length=1, max_length=255)


class InscriptionEtat(BaseModel):
    ouverte: bool
    beta: bool


class ForgotPasswordRequest(BaseModel):
    email: EmailStr

    model_config = ConfigDict(
        json_schema_extra={"examples": [{"email": "toi@example.com"}]}
    )


class ChangePasswordRequest(BaseModel):
    mot_de_passe_actuel: str = Field(min_length=1, max_length=255)
    nouveau_mot_de_passe: str = Field(min_length=12, max_length=255)


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=20, max_length=255)
    password: str = Field(min_length=12, max_length=255)

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "token": "jeton-recu-par-email",
                    "password": "nouveaumotdepasse123",
                }
            ]
        }
    )


class NotificationsResponse(BaseModel):
    declaration: bool
    cellules_royales: bool
    resume_surveillance: bool
    fin_traitement: bool
    resume_frequence: Literal["hebdo", "quotidien"]
    resume_jour: int
    jours_sans_visite_saison: int
    jours_sans_visite_hors_saison: int
    declaration_faite_annee: Optional[int] = None


class NotificationsUpdate(BaseModel):
    """Mise a jour partielle : seules les cles envoyees changent ; cle inconnue = 422."""

    model_config = ConfigDict(extra="forbid")

    declaration: bool = True
    cellules_royales: bool = True
    resume_surveillance: bool = True
    fin_traitement: bool = True
    resume_frequence: Literal["hebdo", "quotidien"] = "hebdo"
    resume_jour: int = Field(default=1, ge=1, le=7)
    jours_sans_visite_saison: int = Field(default=21, ge=7, le=180)
    jours_sans_visite_hors_saison: int = Field(default=60, ge=7, le=180)


class LangueUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    langue: Literal["fr", "en"]


class MessageResponse(BaseModel):
    message: str
    debug_reset_url: Optional[str] = None


class BetaFeedbackCreate(BaseModel):
    category: str = Field(pattern="^(bug|idee|question|autre)$")
    message: str = Field(min_length=10, max_length=4000)
    context: Optional[str] = Field(default=None, max_length=255)


class BetaFeedbackResponse(BaseModel):
    id: UUID
    category: str
    message: str
    context: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ReferenceOptionBase(BaseModel):
    libelle: str = Field(min_length=1, max_length=50)


class ReferenceOptionCreate(ReferenceOptionBase):
    pass


class ReferenceOptionUpdate(ReferenceOptionBase):
    pass


class ReferenceOptionResponse(ReferenceOptionBase):
    id: UUID
    user_id: Optional[UUID] = None
    is_system: bool

    model_config = ConfigDict(from_attributes=True)


class RucherBase(BaseModel):
    nom: str = Field(min_length=1, max_length=150)
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    type_terrain: Optional[str] = Field(default=None, max_length=50)
    statut_activite: str = Field(default="actif", max_length=20)
    statut_peuplement: str = Field(default="peuple", max_length=20)
    commune: Optional[str] = Field(default=None, max_length=100)
    code_postal: Optional[str] = Field(default=None, max_length=10)

    @field_validator("commune", "code_postal", mode="after")
    @classmethod
    def _normaliser_lieu(cls, valeur):
        return _texte_ou_none(valeur)

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "nom": "Rucher Maison",
                    "latitude": 45.123456,
                    "longitude": 3.123456,
                    "type_terrain": "plaine",
                    "statut_activite": "actif",
                    "statut_peuplement": "peuple",
                }
            ]
        }
    )


class RucherCreate(RucherBase):
    pass


class RucherUpdate(RucherBase):
    pass


class RucherResponse(RucherBase):
    id: UUID
    user_id: UUID
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class VisiteRucherBase(BaseModel):
    rucher_id: UUID
    note_meteo: Optional[str] = Field(default=None, max_length=100)
    impression_generale: Optional[str] = None
    note_globale: Optional[int] = Field(default=None, ge=1, le=5)


class VisiteRucherCreate(VisiteRucherBase):
    pass


class VisiteRucherUpdate(VisiteRucherBase):
    pass


class VisiteRucherResponse(VisiteRucherBase):
    id: UUID
    date_visite: datetime

    model_config = ConfigDict(from_attributes=True)


class RucheBase(BaseModel):
    identifiant_personnalise: str = Field(min_length=1, max_length=100)
    rucher_id: Optional[UUID] = None
    is_at_atelier: bool = False
    ref_type_ruche_id: Optional[UUID] = None
    ref_statut_ruche_id: Optional[UUID] = None
    reine_annee_marquage: Optional[int] = Field(default=None, ge=1900, le=2100)
    # Jour J de mise en place de la reine active : l'age se compte depuis ce
    # jour. Sans date, la reine de l'annee en cours est datee du jour de saisie.
    reine_date_mise_en_place: Optional[date] = None
    reine_race: Optional[str] = Field(default=None, max_length=100)
    reine_provenance: Optional[str] = Field(default=None, max_length=150)
    nombre_cadres: Optional[int] = Field(default=None, ge=0, le=100)
    format_ruche: Optional[str] = Field(default=None, max_length=30)
    atelier_id: Optional[UUID] = None
    has_corps: bool = True
    has_hausse: bool = False
    has_partition: bool = False
    has_grille_a_reine: bool = False
    has_nourrisseur: bool = False
    has_toit: bool = True
    has_plancher: bool = True

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "identifiant_personnalise": "R1",
                    "rucher_id": "7b4e5e4f-1f6b-4c9b-8f60-3af6d7bbf7f1",
                    "is_at_atelier": False,
                    "reine_annee_marquage": 2026,
                    "reine_race": "Buckfast",
                    "reine_provenance": "Elevage local",
                }
            ]
        }
    )


MaterielElement = Literal["plancher", "corps", "couvre_cadre", "toit", "partition", "grille", "nourrisseur", "cadres"]


class RucheCreate(RucheBase):
    # `achat` : materiel neuf (le stock range ne bouge pas). `stock` : les
    # elements choisis sont retires du stock range de l'Atelier, au format de
    # la ruche ; refus 409 si une quantite manque.
    origine_materiel: Literal["achat", "stock"] = "achat"
    elements_stock: Optional[list[MaterielElement]] = None


class RucheUpdate(RucheBase):
    pass


class RucheTagCreate(BaseModel):
    libelle: str = Field(min_length=1, max_length=50)


class RucheTagResponse(BaseModel):
    id: UUID
    ruche_id: UUID
    libelle: str
    source: str
    expires_at: Optional[datetime] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class RucheResponse(RucheBase):
    id: UUID
    user_id: UUID
    created_at: datetime
    archived_at: Optional[datetime] = None
    motif_archive: Optional[str] = None
    tags: list[RucheTagResponse] = Field(default_factory=list)
    reine_active_annee: Optional[int] = None

    model_config = ConfigDict(from_attributes=True)

    @computed_field
    @property
    def reine_active_couleur(self) -> Optional[str]:
        return COULEURS_MARQUAGE[self.reine_active_annee % 10] if self.reine_active_annee else None


class RucheDemontageRequest(BaseModel):
    ruche_ids: list[UUID] = Field(min_length=1)
    # Elements remis dans le stock range ; par defaut tous ceux de la ruche.
    elements_stock: Optional[list[Literal["plancher", "corps", "couvre_cadre", "toit", "partition", "grille", "nourrisseur", "cadres", "hausses"]]] = None


class RucheDemontageResponse(BaseModel):
    demontees: int


class TransvasementCreate(BaseModel):
    format_apres: str = Field(min_length=1, max_length=30)
    provenance: Literal["stock", "achat", "ruche_atelier"]
    ruche_atelier_id: Optional[UUID] = None
    # Elements du nouveau contenant (ignores pour une ruche preparee : ce sont les siens).
    elements: list[Literal["plancher", "corps", "couvre_cadre", "toit", "partition", "grille", "nourrisseur"]] = Field(
        default_factory=lambda: ["plancher", "corps", "toit"]
    )
    cadres_transferes: int = Field(ge=0, le=100)
    cadres_ajoutes: int = Field(default=0, ge=0, le=100)
    annee_cire: Optional[int] = Field(default=None, ge=1900, le=2100)
    nouvel_identifiant: Optional[str] = Field(default=None, min_length=1, max_length=100)


class TransvasementResponse(BaseModel):
    id: UUID
    ruche_id: UUID
    visite_ruche_id: Optional[UUID] = None
    date_transvasement: datetime
    format_avant: Optional[str] = None
    format_apres: Optional[str] = None
    provenance: str
    ruche_atelier_id: Optional[UUID] = None
    cadres_transferes: int
    cadres_ajoutes: int
    identifiant_avant: Optional[str] = None
    identifiant_apres: Optional[str] = None
    tag_suggestions: list[str] = Field(default_factory=list)

    model_config = ConfigDict(from_attributes=True)


class AtelierResponse(BaseModel):
    id: UUID
    nom: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ReineCreate(BaseModel):
    date_mise_en_place: datetime
    origine: str = Field(default="inconnue", pattern="^(essaimage|remerage|apport_reine_fecondee|apport_reine_vierge|cellule_royale|inconnue)$")
    race: Optional[str] = Field(default=None, max_length=100)
    provenance: Optional[str] = Field(default=None, max_length=150)


# Code international : couleur selon le dernier chiffre de l'annee.
COULEURS_MARQUAGE = {0: "bleu", 5: "bleu", 1: "blanc", 6: "blanc", 2: "jaune", 7: "jaune", 3: "rouge", 8: "rouge", 4: "vert", 9: "vert"}


class ReineUpdate(BaseModel):
    date_mise_en_place: Optional[datetime] = None
    origine: Optional[str] = Field(default=None, pattern="^(essaimage|remerage|apport_reine_fecondee|apport_reine_vierge|cellule_royale|inconnue)$")
    race: Optional[str] = Field(default=None, max_length=100)
    provenance: Optional[str] = Field(default=None, max_length=150)

    @model_validator(mode="after")
    def _champs_obligatoires_non_nuls(self):
        for name in ("date_mise_en_place", "origine"):
            if name in self.model_fields_set and getattr(self, name) is None:
                raise ValueError(f"{name} ne peut pas etre null")
        return self


class ReineResponse(ReineCreate):
    id: UUID
    ruche_id: UUID
    statut: str
    date_fin: Optional[datetime] = None
    motif_fin: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)

    @computed_field
    @property
    def annee_couleur(self) -> int:
        return self.date_mise_en_place.year

    @computed_field
    @property
    def couleur_marquage(self) -> str:
        return COULEURS_MARQUAGE[self.annee_couleur % 10]


class RucheMoveRequest(BaseModel):
    ruche_ids: list[UUID] = Field(min_length=1)
    target_rucher_id: Optional[UUID] = None
    move_to_atelier: bool = False


class RucheMoveResponse(BaseModel):
    moved_count: int
    target_rucher_id: Optional[UUID] = None
    move_to_atelier: bool


class MouvementRucheResponse(BaseModel):
    id: UUID
    ruche_id: Optional[UUID] = None
    ruche_identifiant: str
    rucher_origine_id: Optional[UUID] = None
    rucher_origine_nom: Optional[str] = None
    rucher_destination_id: Optional[UUID] = None
    rucher_destination_nom: Optional[str] = None
    type_mouvement: str
    date_mouvement: datetime

    model_config = ConfigDict(from_attributes=True)


class InterventionSanitaireCreate(BaseModel):
    ref_type_intervention_id: UUID
    details: Optional[str] = None


class InterventionSanitaireResponse(InterventionSanitaireCreate):
    id: UUID
    ruche_id: UUID
    visite_ruche_id: Optional[UUID] = None
    date_action: datetime

    model_config = ConfigDict(from_attributes=True)


class GestionCadresCreate(BaseModel):
    ref_action_cadre_id: UUID
    quantite: int = Field(ge=1)
    annee_cire: Optional[int] = Field(default=None, ge=1900, le=2100)


class GestionCadresResponse(GestionCadresCreate):
    id: UUID
    ruche_id: UUID
    visite_ruche_id: Optional[UUID] = None

    model_config = ConfigDict(from_attributes=True)


class MouvementHausseCreate(BaseModel):
    quantite_delta: int = Field(ne=0)
    note: Optional[str] = None


class MouvementHausseResponse(MouvementHausseCreate):
    id: UUID
    ruche_id: UUID
    visite_ruche_id: Optional[UUID] = None

    model_config = ConfigDict(from_attributes=True)


class ActionVisiteResponse(BaseModel):
    id: UUID
    libelle: str

    model_config = ConfigDict(from_attributes=True)


def _note_texte_nettoyee(value):
    """Note libre de visite : espaces de bord retires avant la limite de longueur, texte vide = pas de note."""
    if isinstance(value, str):
        return value.strip() or None
    return value


ActionCellulesRoyales = Literal["destruction_totale", "destruction_partielle", "aucune"]


def _action_cellules_coherente(model):
    """L'action menee n'a de sens que si des cellules royales sont signalees."""
    if model.action_cellules_royales is not None and model.cellules_royales is not True:
        raise ValueError("action_cellules_royales exige cellules_royales = true")
    return model


CasePoint = Literal["reine", "couvain", "cellules", "nourriture", "comportement"]


class PointsSurveiller(BaseModel):
    cases: list[CasePoint] = Field(default_factory=list, max_length=20)
    libres: list[Annotated[str, Field(max_length=200)]] = Field(default_factory=list, max_length=10)

    @field_validator("cases")
    @classmethod
    def _sans_doublon(cls, cases: list[str]) -> list[str]:
        return list(dict.fromkeys(cases))

    @field_validator("libres", mode="before")
    @classmethod
    def _sans_blancs(cls, libres):
        if not isinstance(libres, list):
            return libres
        return [x.strip() if isinstance(x, str) else x for x in libres if not (isinstance(x, str) and not x.strip())]


class PointsSurveillerResponse(PointsSurveiller):
    mis_a_jour_le: Optional[datetime] = None


class VisiteRucheBase(BaseModel):
    ruche_id: UUID
    visite_rucher_id: Optional[UUID] = None
    reine_id: Optional[UUID] = None
    reine_vue: Optional[bool] = None
    presence_ponte: Optional[bool] = None

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "rucher_id": "7b4e5e4f-1f6b-4c9b-8f60-3af6d7bbf7f1",
                    "note_meteo": "ensoleille",
                    "impression_generale": "Belle activite",
                    "note_globale": 4,
                }
            ]
        }
    )
    etat_couvain: Optional[str] = Field(default=None, pattern="^(faible|normal|excellent)$")
    nombre_cadres_couvain: Optional[int] = Field(default=None, ge=0)
    reserves_nourriture: Optional[str] = Field(default=None, pattern="^(critique|correct|abondant)$")
    agressivite: Optional[int] = Field(default=None, ge=1, le=5)
    note_ruche: Optional[int] = Field(default=None, ge=1, le=5)
    nombre_cadres_total: Optional[int] = Field(default=None, ge=0)
    corps_present: Optional[bool] = None
    hausse_presente: Optional[bool] = None
    grille_a_reine_presente: Optional[bool] = None
    nourrisseur_present: Optional[bool] = None
    toit_present: Optional[bool] = None
    plancher_present: Optional[bool] = None
    partition_presente: Optional[bool] = None
    source_saisie: str = Field(default="manuelle", pattern="^(manuelle|ia_vocale)$")
    statut_validation: str = Field(default="valide", pattern="^(brouillon|valide)$")
    note_texte: Optional[str] = Field(default=None, max_length=2000)
    cellules_royales: Optional[bool] = None
    action_cellules_royales: Optional[ActionCellulesRoyales] = None
    # Absent ou null : la visite ne se prononce pas (ancien client). Listes vides : plus de point.
    points_surveiller: Optional[PointsSurveiller] = None

    _note_texte = field_validator("note_texte", mode="before")(_note_texte_nettoyee)
    _action_cellules = model_validator(mode="after")(_action_cellules_coherente)

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "ruche_id": "7b4e5e4f-1f6b-4c9b-8f60-3af6d7bbf7f1",
                    "visite_rucher_id": None,
                    "reine_vue": True,
                    "presence_ponte": True,
                    "etat_couvain": "normal",
                    "nombre_cadres_couvain": 4,
                    "reserves_nourriture": "correct",
                    "agressivite": 2,
                    "note_ruche": 4,
                    "nombre_cadres_total": 10,
                    "source_saisie": "manuelle",
                    "statut_validation": "valide",
                }
            ]
        }
    )


class VisiteRucheCreate(VisiteRucheBase):
    # Heure de saisie (visite hors ligne) ; a defaut, heure d'enregistrement.
    date_visite: Optional[datetime] = None
    transvasement: Optional[TransvasementCreate] = None
    # Type de ruche constate a la visite (essaim devenu production...) :
    # applique a la ruche avec la visite, donc aussi hors ligne.
    ref_type_ruche_id: Optional[UUID] = None
    action_ids: list[UUID] = Field(default_factory=list)
    # Tags choisis hors ligne pendant la visite, poses a la synchronisation.
    tags_ajoutes: list[Annotated[str, Field(min_length=1, max_length=50)]] = Field(default_factory=list, max_length=20)
    interventions: list[InterventionSanitaireCreate] = Field(default_factory=list)
    mouvements_cadres: list[GestionCadresCreate] = Field(default_factory=list)
    mouvements_hausses: list[MouvementHausseCreate] = Field(default_factory=list)


class VisiteRucheUpdate(VisiteRucheBase):
    action_ids: list[UUID] = Field(default_factory=list)
    interventions: list[InterventionSanitaireCreate] = Field(default_factory=list)
    mouvements_cadres: list[GestionCadresCreate] = Field(default_factory=list)
    mouvements_hausses: list[MouvementHausseCreate] = Field(default_factory=list)


class VisiteRuchePatch(BaseModel):
    ruche_id: Optional[UUID] = None
    visite_rucher_id: Optional[UUID] = None
    reine_vue: Optional[bool] = None
    presence_ponte: Optional[bool] = None
    etat_couvain: Optional[str] = Field(default=None, pattern="^(faible|normal|excellent)$")
    nombre_cadres_couvain: Optional[int] = Field(default=None, ge=0)
    reserves_nourriture: Optional[str] = Field(default=None, pattern="^(critique|correct|abondant)$")
    agressivite: Optional[int] = Field(default=None, ge=1, le=5)
    note_ruche: Optional[int] = Field(default=None, ge=1, le=5)
    nombre_cadres_total: Optional[int] = Field(default=None, ge=0)
    corps_present: Optional[bool] = None
    hausse_presente: Optional[bool] = None
    grille_a_reine_presente: Optional[bool] = None
    nourrisseur_present: Optional[bool] = None
    toit_present: Optional[bool] = None
    plancher_present: Optional[bool] = None
    partition_presente: Optional[bool] = None
    source_saisie: Optional[str] = Field(default=None, pattern="^(manuelle|ia_vocale)$")
    statut_validation: Optional[str] = Field(default=None, pattern="^(brouillon|valide)$")
    note_texte: Optional[str] = Field(default=None, max_length=2000)
    cellules_royales: Optional[bool] = None
    action_cellules_royales: Optional[ActionCellulesRoyales] = None
    # Absent ou null : la visite ne se prononce pas (ancien client). Listes vides : plus de point.
    points_surveiller: Optional[PointsSurveiller] = None
    action_ids: Optional[list[UUID]] = None
    interventions: Optional[list[InterventionSanitaireCreate]] = None
    mouvements_cadres: Optional[list[GestionCadresCreate]] = None
    mouvements_hausses: Optional[list[MouvementHausseCreate]] = None

    _note_texte = field_validator("note_texte", mode="before")(_note_texte_nettoyee)


class VisiteRucheResponse(BaseModel):
    id: UUID
    ruche_id: UUID
    visite_rucher_id: Optional[UUID] = None
    reine_id: Optional[UUID] = None
    date_visite: datetime
    updated_at: Optional[datetime] = None
    reine_vue: Optional[bool] = None
    presence_ponte: Optional[bool] = None
    etat_couvain: Optional[str] = None
    nombre_cadres_couvain: Optional[int] = None
    reserves_nourriture: Optional[str] = None
    agressivite: Optional[int] = None
    note_ruche: Optional[int] = None
    nombre_cadres_total: Optional[int] = None
    corps_present: Optional[bool] = None
    hausse_presente: Optional[bool] = None
    partition_presente: Optional[bool] = None
    grille_a_reine_presente: Optional[bool] = None
    nourrisseur_present: Optional[bool] = None
    toit_present: Optional[bool] = None
    plancher_present: Optional[bool] = None
    source_saisie: str
    statut_validation: str
    note_texte: Optional[str] = None
    cellules_royales: Optional[bool] = None
    action_cellules_royales: Optional[str] = None
    points_surveiller: Optional[PointsSurveiller] = None
    tags_ajoutes: list[str] = Field(default_factory=list)
    tags_retires: list[str] = Field(default_factory=list)
    actions: list[ActionVisiteResponse] = Field(default_factory=list)
    interventions: list[InterventionSanitaireResponse] = Field(default_factory=list)
    mouvements_cadres: list[GestionCadresResponse] = Field(default_factory=list)
    mouvements_hausses: list[MouvementHausseResponse] = Field(default_factory=list)
    tag_suggestions: list[str] = Field(default_factory=list)
    tag_removal_suggestions: list[str] = Field(default_factory=list)
    # Effets annexes non appliques (ex. transvasement refuse faute de stock).
    avertissements: list[str] = Field(default_factory=list)

    model_config = ConfigDict(from_attributes=True)


class VisiteHistoriqueItem(BaseModel):
    id: UUID
    ruche_id: UUID
    rucher_label: str
    ruche_label: str
    date_visite: datetime
    type_evenement: str = "visite"
    note_ruche: Optional[int] = None
    poids_miel_kg: Optional[float] = None
    source_saisie: str
    statut_validation: str
    note_texte: Optional[str] = None
    nombre_cadres_couvain: Optional[int] = None
    reine_vue: Optional[bool] = None
    tags_ajoutes: list[str] = Field(default_factory=list)
    tags_retires: list[str] = Field(default_factory=list)


class VisiteHistoriqueResponse(BaseModel):
    total: int
    visits: list[VisiteHistoriqueItem]


class VisiteSynthesePeriodeResponse(BaseModel):
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    ruche_id: Optional[UUID] = None
    rucher_id: Optional[UUID] = None
    total_visites_ruche: int
    total_visites_rucher: int
    visites_manuelles: int
    visites_ia_vocale: int
    brouillons_ia: int
    note_ruche_moyenne: Optional[float] = None
    note_rucher_moyenne: Optional[float] = None
    taux_reine_vue: Optional[float] = None


class VisiteSyntheseAvanceePeriode(BaseModel):
    start_date: date
    end_date: date
    total_visites: int
    note_moyenne: Optional[float] = None
    taux_reine_vue: Optional[float] = None
    taux_couvain: Optional[float] = None
    cadres_total_moyens: Optional[float] = None
    cadres_couvain_moyens: Optional[float] = None
    taux_cadres_couvain: Optional[float] = None


class RucheSansVisiteResponse(BaseModel):
    ruche_id: UUID
    identifiant_personnalise: str
    rucher_nom: Optional[str] = None
    derniere_visite: Optional[datetime] = None
    jours_depuis_visite: Optional[int] = None


class VisiteSyntheseAvanceeResponse(BaseModel):
    window_days: int
    current: VisiteSyntheseAvanceePeriode
    previous: VisiteSyntheseAvanceePeriode
    note_delta: Optional[float] = None
    visites_delta: Optional[int] = None
    reine_delta: Optional[float] = None
    couvain_delta: Optional[float] = None
    uncovered_hives: list[RucheSansVisiteResponse] = Field(default_factory=list)


class RecolteBase(BaseModel):
    ruche_id: UUID
    visite_ruche_id: Optional[UUID] = None
    lot_id: Optional[UUID] = None
    poids_miel_kg: float = Field(ge=0)

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "ruche_id": "7b4e5e4f-1f6b-4c9b-8f60-3af6d7bbf7f1",
                    "visite_ruche_id": "8c5a7a54-3ca8-4b44-9a72-03f5139b11b3",
                    "poids_miel_kg": 18.5,
                }
            ]
        }
    )


class RecolteCreate(RecolteBase):
    pass


class RecolteUpdate(RecolteBase):
    pass


class RecolteResponse(RecolteBase):
    id: UUID
    ruche_id: Optional[UUID] = None  # nul si la ruche a ete supprimee
    ruche_identifiant: Optional[str] = None
    rucher_nom: Optional[str] = None
    date_recolte: datetime

    model_config = ConfigDict(from_attributes=True)


class LotMielBase(BaseModel):
    date_extraction: date
    type_miel: Optional[str] = Field(default=None, max_length=100)
    poids_kg: Optional[float] = Field(default=None, ge=0)
    remarques: Optional[str] = Field(default=None, max_length=2000)

    @field_validator("type_miel", "remarques", mode="before")
    @classmethod
    def _strip_lot(cls, valeur):
        return _texte_ou_none(valeur)


class LotMielCreate(LotMielBase):
    numero: Optional[str] = Field(default=None, max_length=50)  # vide = propose par le serveur

    @field_validator("numero", mode="before")
    @classmethod
    def _strip_numero(cls, valeur):
        return _texte_ou_none(valeur)


class LotMielUpdate(LotMielBase):
    numero: str = Field(min_length=1, max_length=50)

    @field_validator("numero", mode="before")
    @classmethod
    def _strip_numero(cls, valeur):
        return valeur.strip() if isinstance(valeur, str) else valeur


class LotMielResponse(LotMielBase):
    id: UUID
    numero: str
    nombre_recoltes: int = 0
    poids_recoltes_kg: float = 0.0
    ruchers: list[str] = Field(default_factory=list)


TexteCourt = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


class ConsommablePayload(BaseModel):
    nom: TexteCourt
    unite: Literal["unite", "kg", "g", "l", "ml", "m"]
    quantite: Decimal = Field(default=Decimal("0"), ge=0, max_digits=10, decimal_places=3)


class ConsommableResponse(ConsommablePayload):
    id: UUID

    model_config = ConfigDict(from_attributes=True)


class EntretienPayload(BaseModel):
    date_action: date
    action: TexteCourt
    materiel: TexteCourt
    nombre: Optional[int] = Field(default=None, gt=0, le=1_000_000)
    note: Optional[str] = Field(default=None, max_length=2000)

    @field_validator("note", mode="before")
    @classmethod
    def _strip_note(cls, valeur):
        return _texte_ou_none(valeur)


class EntretienResponse(EntretienPayload):
    id: UUID

    model_config = ConfigDict(from_attributes=True)


class RucheASurveiller(BaseModel):
    ruche_id: UUID
    identifiant_personnalise: str
    rucher_nom: Optional[str] = None
    motifs: list[str]


class FicheVisite(BaseModel):
    date_visite: datetime
    note_ruche: Optional[int] = None
    nombre_cadres_total: Optional[int] = None
    nombre_cadres_couvain: Optional[int] = None
    reine_vue: Optional[bool] = None
    presence_ponte: Optional[bool] = None


class FicheMouvementCadre(BaseModel):
    date: Optional[datetime] = None
    action: Optional[str] = None
    quantite: int
    annee_cire: Optional[int] = None


class FicheRecolte(BaseModel):
    date_recolte: datetime
    poids_miel_kg: float


class FicheRucheResponse(BaseModel):
    """Fiche ruche en lecture seule pour l'onglet Statistiques (une requete)."""
    ruche: RucheResponse
    rucher_nom: Optional[str] = None
    reine_active: Optional[ReineResponse] = None
    age_reine: Optional[float] = None
    reines: list[ReineResponse]
    materiel: dict[str, int]
    visites: list[FicheVisite]
    derniere_visite: Optional[datetime] = None
    mouvements_cadres: list[FicheMouvementCadre]
    age_moyen_cadres: Optional[float] = None
    recoltes: list[FicheRecolte]
    miel_total_kg: float
    transvasements: list[TransvasementResponse]
    surveillance: list[str]


class MielParRuche(BaseModel):
    ruche_id: UUID
    identifiant_personnalise: str
    poids_total_kg: float


class FicheRucherResponse(BaseModel):
    """Synthese d'un rucher sur la fenetre choisie (une requete)."""
    rucher_id: UUID
    nom: str
    type_terrain: Optional[str] = None
    ruches_actives: int
    par_format: dict[str, int]
    par_type: dict[str, int]
    reines_actives: int
    age_moyen_reines: Optional[float] = None
    reines_plus_2_ans: int
    visites_periode: int
    ruches_visitees_periode: int
    note_moyenne: Optional[float] = None
    couvain_moyen: Optional[float] = None
    miel_total_kg: float
    miel_par_ruche: list[MielParRuche]
    surveillance: list[RucheASurveiller]


class RecolteStatsByRuche(BaseModel):
    ruche_id: UUID
    identifiant_personnalise: str
    total_recoltes: int
    poids_total_kg: float
    poids_moyen_kg: float


class RecolteStatsByRucher(BaseModel):
    rucher_id: UUID
    nom_rucher: str
    total_recoltes: int
    poids_total_kg: float
    poids_moyen_kg: float


class RecolteStatsByYear(BaseModel):
    annee: int
    total_recoltes: int
    poids_total_kg: float
    poids_moyen_kg: float


class RecolteStatsRollingPeriod(BaseModel):
    days: int
    total_recoltes: int
    poids_total_kg: float
    poids_moyen_kg: float


class RecolteStatsSeason(BaseModel):
    saison_label: str
    season_start_year: int
    season_start_month: int
    total_recoltes: int
    poids_total_kg: float
    poids_moyen_kg: float


class StatistiquesTableauBordResponse(BaseModel):
    year: int
    # Fenetre effectivement appliquee aux visites et recoltes.
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    total_ruches: int
    ruches_actives: int
    ruches_atelier: int
    ruchers_count: int
    mortalite_percent: float
    miel_total_kg: float
    recoltes_count: int
    visites_count: int
    reines_actives: int
    age_moyen_reines: Optional[float] = None
    reines_agees_count: int
    age_moyen_cadres: Optional[float] = None
    cadres_anciens_count: int
    potential_new_colonies: int
    potential_new_colonies_par_format: dict[str, int] = {}
    type_distribution: dict[str, int]
    rucher_distribution: dict[str, int]


class VisitesParMoisPoint(BaseModel):
    month: str
    count: int


class VisitesParMoisResponse(BaseModel):
    season_start_year: int
    months: list[VisitesParMoisPoint]


class DerniereVisiteRuche(BaseModel):
    ruche_id: UUID
    date_visite: Optional[datetime] = None
    nombre_cadres_total: Optional[int] = None
    nombre_cadres_couvain: Optional[int] = None
    note_ruche: Optional[int] = None
    statut_validation: Optional[str] = None


class SuiviDerniereVisite(BaseModel):
    date_visite: datetime
    reine_vue: Optional[bool] = None
    presence_ponte: Optional[bool] = None
    etat_couvain: Optional[str] = None
    reserves_nourriture: Optional[str] = None
    cellules_royales: Optional[bool] = None
    note_ruche: Optional[int] = None
    nombre_cadres_couvain: Optional[int] = None
    hausse_presente: Optional[bool] = None
    hausse_posee: bool
    hausses_retirees: bool
    cadre_temoin_ajoute: bool
    transvasement: bool
    tags_poses: list[str]


class SuiviRuche(BaseModel):
    ruche_id: UUID
    identifiant_personnalise: str
    rucher_id: UUID
    rucher_nom: str
    format_ruche: Optional[str] = None
    tags: list[str]
    points: PointsSurveiller
    derniere_visite: Optional[SuiviDerniereVisite] = None


class StatistiquesCheptelResponse(BaseModel):
    ruchers_actifs: int
    ruches_suivies: int
    ruches_atelier: int
    derniere_visite: Optional[date] = None
    # Ruches en rucher (hors Atelier) sans visite depuis 30 jours.
    ruches_sans_visite_recente: int
    # Ruches en rucher visitees au moins une fois depuis le 1er janvier.
    ruches_visitees_annee: int = 0
    visites_a_valider: int = 0
    reines_actives: int
    reines_plus_2_ans: int = 0
    age_moyen_reines: Optional[float] = None
    # Moyennes calculees sur la derniere visite de chaque ruche, pas sur toutes
    # les visites: sinon une ruche visitee souvent pese plus lourd que les autres.
    cadres_moyens_par_ruche: Optional[float] = None
    # Cadres occupes / capacite du corps (10 Dadant, 8 Warre, 6 ruchette), 0 a 1.
    taux_occupation_cadres: Optional[float] = None
    taux_couvain_moyen: Optional[float] = None
    ruches_a_surveiller: list[RucheASurveiller]


class RecolteStatsQuery(BaseModel):
    year: Optional[int] = Field(default=None, ge=1900, le=2100)
    start_date: Optional[date] = None
    end_date: Optional[date] = None


class MaterielAtelierBase(BaseModel):
    ref_type_materiel_id: Optional[UUID] = None
    modele: Optional[str] = Field(default=None, max_length=100)
    format_materiel: Optional[str] = Field(default=None, max_length=30)
    quantite_atelier: int = Field(ge=0)
    quantite_en_service: int = Field(ge=0)

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "ref_type_materiel_id": "b4f5d6c7-8a9b-4cde-9f01-1234567890ab",
                    "modele": "Dadant 10",
                    "quantite_atelier": 12,
                    "quantite_en_service": 4,
                }
            ]
        }
    )


class MaterielAtelierCreate(MaterielAtelierBase):
    pass


class MaterielAtelierUpdate(MaterielAtelierBase):
    pass


class MaterielAtelierResponse(MaterielAtelierBase):
    id: UUID
    user_id: UUID
    quantite_en_service_manuelle: int
    quantite_en_service_calculee: int
    quantite_en_service_totale: int

    model_config = ConfigDict(from_attributes=True)


class MaterielStockSyntheseByType(BaseModel):
    ref_type_materiel_id: UUID
    libelle_type_materiel: str
    format_materiel: Optional[str] = None
    quantite_atelier_totale: int
    quantite_en_service_manuelle_totale: int
    quantite_en_service_calculee: int
    quantite_en_service_totale: int
    # Materiel des ruches montees et rangees a l'Atelier (ni range en vrac, ni en service).
    quantite_ruches_atelier_calculee: int = 0
    quantite_stock_totale: int


class IaVocaleAnalyseRequest(BaseModel):
    ruche_id: UUID
    transcription: str = Field(min_length=1, max_length=4000)
    visite_rucher_id: Optional[UUID] = None
    audio_reference: Optional[str] = Field(default=None, max_length=255)
    save_as_draft: bool = False


class IaVocaleAnalyseResponse(BaseModel):
    audio_reference: Optional[str] = None
    transcription: str
    statut_validation: str
    confidence: float
    missing_fields: list[str] = Field(default_factory=list)
    extracted_visit: dict[str, object]
    saved_visite: Optional[VisiteRucheResponse] = None

    model_config = ConfigDict(from_attributes=True)


class IaVocaleTranscriptionResponse(BaseModel):
    audio_reference: str
    transcription: str
    detected_language: str
    duration_seconds_estimate: float

    model_config = ConfigDict(from_attributes=True)


class ApiEventResponse(BaseModel):
    id: UUID
    request_id: str
    user_id: Optional[UUID] = None
    method: str
    path: str
    status_code: int
    duration_ms: float
    error_code: Optional[str] = None
    error_message: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ApiObservabilityPath(BaseModel):
    path: str
    requests: int
    errors: int
    average_duration_ms: float


class ApiObservabilitySummary(BaseModel):
    window_events: int
    requests: int
    errors: int
    error_rate_percent: float
    average_duration_ms: float
    p95_duration_ms: float
    critical_paths: list[ApiObservabilityPath] = Field(default_factory=list)


class CadreAgeParRuche(BaseModel):
    ruche_id: UUID
    identifiant_personnalise: str
    total_cadres_declares: int
    total_cadres_avec_annee_cire: int
    age_moyen_cire: Optional[float] = None
    age_max_cire: Optional[int] = None
    cadres_plus_de_3_ans: int
    alerte_renouvellement: bool


class CadreAgeBucket(BaseModel):
    age_cire: int
    quantite: int


class CadreAgeDetailResponse(BaseModel):
    ruche_id: UUID
    identifiant_personnalise: str
    total_cadres_declares: int
    total_cadres_avec_annee_cire: int
    age_moyen_cire: Optional[float] = None
    age_max_cire: Optional[int] = None
    cadres_plus_de_3_ans: int
    alerte_renouvellement: bool
    buckets: list[CadreAgeBucket] = Field(default_factory=list)

    model_config = ConfigDict(from_attributes=True)


# --- Creation rapide, modeles de ruche et import -------------------------------

class ElementsRuche(BaseModel):
    """Elements presents dans une ruche ; le couvre-cadre suit le corps."""
    has_corps: bool = True
    has_toit: bool = True
    has_plancher: bool = True
    has_grille_a_reine: bool = False
    has_nourrisseur: bool = False
    has_hausse: bool = False
    has_partition: bool = False


class RucheRapide(ElementsRuche):
    identifiant_personnalise: str = Field(min_length=1, max_length=100)
    ref_type_ruche_id: Optional[UUID] = None
    format_ruche: Optional[str] = Field(default=None, max_length=30)
    nombre_cadres: Optional[int] = Field(default=None, ge=0, le=100)
    # Annee de mise en place de la reine : cree la reine active (sans annee, pas de reine).
    reine_annee_marquage: Optional[int] = Field(default=None, ge=1900, le=2100)


class CreationRapideRequest(BaseModel):
    # Nouveau rucher (`rucher`) ou rucher existant (`rucher_id`), pas les deux.
    rucher: Optional[RucherCreate] = None
    rucher_id: Optional[UUID] = None
    ruches: list[RucheRapide] = Field(min_length=1, max_length=200)


class CreationRapideResponse(BaseModel):
    rucher: RucherResponse
    ruches_creees: int


class ModeleRucheCreate(ElementsRuche):
    nom: str = Field(min_length=1, max_length=80)
    ref_type_ruche_id: Optional[UUID] = None
    format_ruche: Optional[str] = Field(default=None, max_length=30)
    nombre_cadres: Optional[int] = Field(default=None, ge=0, le=100)


class ModeleRucheResponse(ModeleRucheCreate):
    id: UUID
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


ChampImport = Literal["rucher", "identifiant", "type_ruche", "format", "nombre_cadres", "annee_reine"]


class ImportAnalyseRequest(BaseModel):
    nom_fichier: str = Field(min_length=1, max_length=255)
    contenu_base64: str = Field(min_length=1, max_length=1_200_000)
    # Colonne du fichier (en-tete) choisie pour chaque champ ; devinee si absente.
    correspondance: Optional[dict[ChampImport, Optional[str]]] = None


class LigneImport(BaseModel):
    rucher: str = Field(default="", max_length=150)
    identifiant: str = Field(default="", max_length=100)
    type_ruche: Optional[str] = Field(default=None, max_length=100)
    format_ruche: Optional[str] = Field(default=None, max_length=30)
    nombre_cadres: Optional[str] = Field(default=None, max_length=10)
    annee_reine: Optional[str] = Field(default=None, max_length=30)


class LigneImportVerifiee(LigneImport):
    numero: int
    erreurs: list[str] = Field(default_factory=list)
    rucher_existant: bool = False


class ImportVerificationRequest(BaseModel):
    lignes: list[LigneImport] = Field(min_length=1, max_length=1000)


class ImportVerificationResponse(BaseModel):
    colonnes: list[str] = Field(default_factory=list)
    correspondance: dict[str, Optional[str]] = Field(default_factory=dict)
    lignes: list[LigneImportVerifiee]
    nb_erreurs: int
    ruchers_a_creer: list[str] = Field(default_factory=list)


class ImportResultat(BaseModel):
    ruches_creees: int
    ruchers_crees: int


class TraitementCreate(BaseModel):
    ruche_ids: list[UUID] = Field(min_length=1, max_length=500)
    type_intervention_id: Optional[UUID] = None
    produit: str = Field(min_length=1, max_length=150)
    substance_active: Optional[str] = Field(default=None, max_length=150)
    lot: Optional[str] = Field(default=None, max_length=80)
    quantite: Optional[Decimal] = Field(default=None, ge=0, max_digits=10, decimal_places=2)
    unite: Optional[str] = Field(default=None, max_length=20)
    date_debut: date
    date_fin: Optional[date] = None
    ordonnance_ref: Optional[str] = Field(default=None, max_length=150)
    details: Optional[str] = Field(default=None, max_length=2000)

    @field_validator("produit", "substance_active", "lot", "unite", "ordonnance_ref", "details")
    @classmethod
    def _strip(cls, value):
        if value is None:
            return None
        value = value.strip()
        return value or None

    @model_validator(mode="after")
    def _check(self):
        if not self.produit:
            raise ValueError("Le produit est obligatoire")
        if len(set(self.ruche_ids)) != len(self.ruche_ids):
            raise ValueError("ruche_ids contient des doublons")
        if self.date_fin is not None and self.date_fin < self.date_debut:
            raise ValueError("date_fin doit etre posterieure ou egale a date_debut")
        return self


class TraitementRucheResponse(BaseModel):
    ruche_id: Optional[UUID] = None
    identifiant: Optional[str] = None


class TraitementResponse(BaseModel):
    traitement_id: Optional[UUID] = None
    intervention_id: Optional[UUID] = None
    type_intervention: Optional[str] = None
    date_action: datetime
    produit: Optional[str] = None
    substance_active: Optional[str] = None
    lot: Optional[str] = None
    quantite: Optional[Decimal] = None
    unite: Optional[str] = None
    date_debut: Optional[date] = None
    date_fin: Optional[date] = None
    ordonnance_ref: Optional[str] = None
    details: Optional[str] = None
    rucher_id: Optional[UUID] = None
    rucher_nom: Optional[str] = None
    ruches: list[TraitementRucheResponse] = Field(default_factory=list)


class TraitementSuggestion(BaseModel):
    produit: str
    substance_active: Optional[str] = None
    lot: Optional[str] = None
    unite: Optional[str] = None


class RegistreControleResponse(BaseModel):
    champs_manquants: list[str]
    mention: str
