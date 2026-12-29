/*    CDSI69
     Version : 2.18 -- décembre 2026
    Fichier : package.json

    Auteurs :
        Claude Frey
        &
        OpenAI ChatGPT

    
    Architecture :
        aide.html 
        index.html
        manifest.json
        package.json
        package-lock.json
        service-worker.js
        test-gps.html
        Version.txt
        vite.config.js
            |
            |__js
                +__app.js
                +__carte.js
                +__debug.js
                +__dictee.js
                +__export.js
                +__export_GPX.js
                +__gps.js
                +__gpx.js
                +__jszip.min.js
                +__leaflet.js
                +__leaflet-omnivore.js
                +__photos.js
                +__sauvegarde.js
                +__waypoints.js
                +__xlsx.bundle.js
                +__xlsx.full.min.js
            |__css
                +leaflet.css
                +__style.js
            |__dist
                |__assets
                |__images
                |__js
                +__index.html
            |__Documents
                +__CDSI69_Carnet_d_architecture_v1
            |__icones
                +__icon-50.png
                +__icon-125.png
                +__icon-192.png
                +__icon-512.png
            |__images
            |__node_modules
            |__public
                |__images
                |__js 
*/

'use strict';



window.onerror = function(message, source, lineno, colno, erreur) {

    
};

const VERSION_CDSI = "V2.14.0-dev20 08 2026 07h02";

//document.getElementById("versionCDSI").textContent =
//    "CDSI69 " + VERSION_CDSI;


    let carte = null;

const modeGPX=document.getElementById('modeGPX');
const modeSansGPX=document.getElementById('modeSansGPX');
const zoneGPX=document.getElementById('zoneGPX');
const zoneTrace=document.getElementById('zoneTrace');
const etatMode=document.getElementById('etatMode');
const etatCircuit=document.getElementById('etatCircuit');
const etatGPS = document.getElementById("etatGPS");
const nomTrace=document.getElementById('nomTrace');
const btnCommencer=document.getElementById('btnCommencer');
let nomCollecte = "";
let identifiantCollecte = null;
const informationsCollecte = {

    commune: "",
    lieu: "",
    acces: "",
    collecteurs: "",
    vitesse: 3.5

};

// =============================================
// Identifiant unique d'une collecte
// =============================================

function creerIdentifiantCollecte() {

    if (
        window.crypto &&
        typeof window.crypto.randomUUID === "function"
    ) {
        return window.crypto.randomUUID();
    }

    return (
        Date.now().toString(36) +
        "-" +
        Math.random().toString(36).substring(2)
    );

}

let collecteActive = null;
let verrouEcran = null;
let collecteEnCoursPourEcran = false;
let collecteReprise = false;

const COLONNES_EXCEL = [
    "WP",
    "Balisage",
    "Agglo",
    "Cheminement",
    "Signalétique",
    "Sécurité",
    "Nuisances",
    "Observations",
    "POI",
    "Pas à pas",
    "PK",
    "Entre deux",
    "Photos",
    "Latitude",
    "Longitude",
    "Altitude (m)",
    "Écart altitude (m)",
    "Date et heure de création"
];
let photoEnCours = null;
let referencePhotoEnCours = "";


modeGPX.addEventListener('change',majInterface);
// =============================================
// Maintien de l'écran éveillé pendant la collecte
// =============================================

async function activerVerrouEcran() {

    if (!("wakeLock" in navigator)) {
        console.warn(
            "Le maintien de l'écran éveillé n'est pas pris en charge."
        );
        return;
    }

    if (document.visibilityState !== "visible") {
        return;
    }

    if (verrouEcran && !verrouEcran.released) {
        return;
    }

    try {

        const nouveauVerrou =
            await navigator.wakeLock.request("screen");

        verrouEcran = nouveauVerrou;

        console.info(
    "CDSI69 : maintien de l'écran ACTIVÉ."
);

               nouveauVerrou.addEventListener("release", function() {

            console.warn(
                "CDSI69 : le maintien de l'écran a été LIBÉRÉ."
            );

            if (verrouEcran === nouveauVerrou) {
                verrouEcran = null;
            }

        });

    } catch (erreur) {

        verrouEcran = null;

        console.warn(
            "Impossible de maintenir l'écran éveillé :",
            erreur
        );

    }
}


// Libérer le verrou à la fin de la collecte
async function libererVerrouEcran() {

    const verrou = verrouEcran;

    verrouEcran = null;

    if (!verrou) {
        return;
    }

    try {

        await verrou.release();

    } catch (erreur) {

        console.warn(
            "Impossible de libérer le verrou d'écran :",
            erreur
        );

    }
}


// Réactiver le verrou lorsque l'application revient au premier plan
document.addEventListener("visibilitychange", function() {

    if (
        document.visibilityState === "visible" &&
        collecteEnCoursPourEcran === true
    ) {

        activerVerrouEcran();

    }

});

modeSansGPX.addEventListener('change',majInterface);
if (nomTrace) {
    nomTrace.addEventListener('input', majInterface);
}
// Mise en état initial de l'interface
majInterface();

// Création de la carte
initialiserCarte();

// Démarrage de la surveillance GPS

testerGPS();


function majInterface(){
  console.log(
    "majInterface - GPX =",
    modeGPX.checked,
    "Trace =",
    modeSansGPX.checked
);
const blocEcart = document.getElementById("blocEcart");
  if(modeGPX.checked){
    blocEcart.style.display = "";
zoneTrace.style.display = 'none';
 zoneGPX.innerHTML = `
  <p><strong>Circuit de référence</strong></p>

  <input
      type="file"
      id="gpxFile"
      accept=".gpx">

  <p id="nomGPX">Aucun circuit sélectionné</p>
`;

    document
      .getElementById("gpxFile")
      .addEventListener(
          "change",
          chargerGPX
      );

    zoneGPX.style.display='block';
    zoneTrace.style.display='none';

    etatMode.textContent='🟢 Mode : Le circuit est choisi';
    etatCircuit.textContent='🔴 Aucun circuit sélectionné';
  }
  if(modeSansGPX.checked){
    blocEcart.style.display = "none";
    zoneGPX.style.display='none';
    zoneTrace.style.display='block';
    etatMode.textContent='🟢 Mode : Nouvelle trace';
    etatCircuit.textContent=nomTrace.value.trim()
      ? '🟢 Trace nommée'
      : '🔴 Nom de trace manquant';
  }
  verifierDemarrage();
}

function verifierDemarrage() {

    let ok = false;

    if (MODE_DEBUG) {

        btnCommencer.disabled = false;

        return;
    }

    const gpsOK =
        latitudeGPS !== null &&
        longitudeGPS !== null;

    if (
        modeGPX.checked &&
        gpsOK
    ) {

        ok = true;
    }

    if (
        modeSansGPX.checked &&
        gpsOK
    ) {

        ok = true;
    }

    btnCommencer.disabled = !ok;
}


// -------- Migration V2.03a --------
const prep=document.getElementById('cdsi_preparation');
const collecte=document.getElementById('cdsi_collecte');
const btn=document.getElementById('btnCommencer');


btn.addEventListener(
    "click",
    function () {

      

        ouvrirFenetreInitialisation();

    }
);
document
    .getElementById("btnWaypoint")
    .addEventListener(
        "click",
        nouveauPointDeReleve
    );

document
    .getElementById("btnSupprimerPhotoVisionneuse")
    .addEventListener(
        "click",
        supprimerPhotoCourante
    );

    document.getElementById("btnTerminerCollecte")
        .addEventListener("click", terminerCollecte);

document.getElementById("btnArchiverCollecte")
        .addEventListener("click", archiverCollecte);

        document
    .getElementById("btnEnregistrerCommentairePhoto")
    .addEventListener(
        "click",
        enregistrerCommentairePhoto
    );

   
    // ===== Nouveau =====

document
    .getElementById("btnRetourCollecte")
    .addEventListener(
        "click",
        function () {

          
            collecte.style.display = "none";
            prep.style.display = "block";

            majInterface();

        }
    );

// ===================


document
    .getElementById("btnDemarrerCollecte")
    .addEventListener(
        "click",
        validerInitialisation
    );

function validerInitialisation() {

    nomCollecte = document
        .getElementById("nomCollecteInitial")
        .value
        .trim();

if (nomCollecte === "") {

    alert("Veuillez saisir un nom de collecte.");

    return;

}

informationsCollecte.commune =
    document
        .getElementById("communeDepart")
        .value
        .trim();

informationsCollecte.lieu =
    document
        .getElementById("lieuDepart")
        .value
        .trim();

informationsCollecte.acces =
    document
        .getElementById("accesDepart")
        .value
        .trim();

informationsCollecte.collecteurs =
    document
        .getElementById("collecteurs")
        .value
        .trim();

if (informationsCollecte.collecteurs === "") {

    alert("Veuillez saisir le nom du ou des collecteurs.");

    return;

}

informationsCollecte.vitesse =
    Number(
        document
            .getElementById("vitesseMoyenne")
            .value
    );

if (informationsCollecte.vitesse <= 0) {

    alert("La vitesse moyenne doit être supérieure à 0 km/h.");

    return;

}

    fermerFenetreInitialisation();

    demarrerCollecte();

}


async function demarrerCollecte() {

    // =============================================
    // Vérification avant démarrage
    // =============================================

    const sansGPX = modeSansGPX.checked;

    if (sansGPX) {

        const nom = document.getElementById("nomTrace").value.trim();

        if (nom === "") {

            alert(
                "⚠️ Veuillez saisir un nom dans la page d'accueil avant de démarrer la nouvelle trace."
            );

            return;
        }

    } else {

        if (!contenuGPX) {

            alert(
                "⚠️ Veuillez choisir un circuit GPX dans la page d'accueil avant de démarrer la collecte."
            );

            return;
        }

    }

    // Identifiant unique de cette nouvelle collecte
    identifiantCollecte = creerIdentifiantCollecte();

    collecteReprise = false;

   

    collecteActive = true;
    collecteEnCoursPourEcran = true;

    // Autorise le signal sonore d'alerte.
    activerAudioAlerteGPS();

    await activerVerrouEcran();

    // =============================================
    // Changement d'écran
    // =============================================

    prep.style.display = "none";
    collecte.style.display = "block";

    const blocEcart = document.getElementById("blocEcart");

    // =============================================
    // Préparation selon le mode choisi
    // =============================================

    if (sansGPX) {

        blocEcart.style.display = "none";

        // Mémoriser le nom de la nouvelle trace
        nomCollecte = document.getElementById("nomTrace").value.trim();

        // Réinitialiser la collecte et préparer la carte
        nouvelleCollecte();
        initialiserCarte();

    } else {

        blocEcart.style.display = "";

    }

    // Préparation de la collecte : une seule fois
    preparerCollecte();

    // Mise à jour du nom affiché
    const tdbCircuit = document.getElementById("tdbCircuit");

    if (tdbCircuit) {
        tdbCircuit.textContent = nomCollecte;
    }

    // Démarrage de la sauvegarde automatique
    demarrerSauvegardeAutomatique();

    // =============================================
    // Redessin de la carte
    // =============================================

    setTimeout(function() {

        if (carte) {

            carte.invalidateSize();

            if (traceGPX) {

                carte.fitBounds(traceGPX.getBounds());

            }

        }

    }, 200);

}


// ======================================================
// OUTILS D'INTERFACE UTILISATEUR
// ======================================================
function choisirBalisage(valeur) {

    // Mémorise le balisage
    document.getElementById("balisage").value = valeur;

    // Tous les boutons redeviennent gris
    document.getElementById("btnGR").classList.remove("selectionne");
    document.getElementById("btnGRP").classList.remove("selectionne");
    document.getElementById("btnPR").classList.remove("selectionne");
    document.getElementById("btnAucun").classList.remove("selectionne");
    document.getElementById("btnAutre").classList.remove("selectionne");

    // Le bouton choisi devient vert
    if (valeur == "GR")
        document.getElementById("btnGR").classList.add("selectionne");

    if (valeur == "GRP")
        document.getElementById("btnGRP").classList.add("selectionne");

    if (valeur == "PR")
        document.getElementById("btnPR").classList.add("selectionne");

    if (valeur == "Aucun")
        document.getElementById("btnAucun").classList.add("selectionne");
    if (valeur == "Autre")
    document.getElementById("btnAutre").classList.add("selectionne");

// Affiche ou masque la zone "Autre"

if (valeur == "Autre") {

    document.getElementById("zoneAutreBalisage").style.display = "block";
    document.getElementById("balisageAutre").focus();
}
else {

    document.getElementById("zoneAutreBalisage").style.display = "none";
    document.getElementById("balisageAutre").value = "";
}
}

function choisirSignaletique(valeur) {

    // Mémorise la signalétique
    document.getElementById("signaletique").value = valeur;

    // Tous les boutons redeviennent gris
    document.getElementById("btnSigAucun").classList.remove("selectionne");
    document.getElementById("btnDIR").classList.remove("selectionne");
    document.getElementById("btnFLE").classList.remove("selectionne");
    document.getElementById("btnDEP").classList.remove("selectionne");
    document.getElementById("btnINFO").classList.remove("selectionne");
    document.getElementById("btnSECU").classList.remove("selectionne");
    document.getElementById("btnSigAutre").classList.remove("selectionne");

    // Le bouton choisi devient vert
    if (valeur == "AUCUN")
        document.getElementById("btnSigAucun").classList.add("selectionne");

    if (valeur == "DIR")
        document.getElementById("btnDIR").classList.add("selectionne");

    if (valeur == "FLE")
        document.getElementById("btnFLE").classList.add("selectionne");

    if (valeur == "DEP")
        document.getElementById("btnDEP").classList.add("selectionne");

    if (valeur == "INFO")
        document.getElementById("btnINFO").classList.add("selectionne");

    if (valeur == "SECU")
        document.getElementById("btnSECU").classList.add("selectionne");

    if (valeur == "AUTRE")
        document.getElementById("btnSigAutre").classList.add("selectionne");

    // Affiche ou masque la zone "Autre"

    if (valeur == "AUTRE") {

        document.getElementById("zoneAutreSignaletique").style.display = "block";
        document.getElementById("signaletiqueAutre").focus();
    }
    else {

        document.getElementById("zoneAutreSignaletique").style.display = "none";
        document.getElementById("signaletiqueAutre").value = "";
    }
}

function choisirSecurite(valeur) {

    // Mémorise le choix
    document.getElementById("securite").value = valeur;

    // Tous les boutons redeviennent gris
    document.getElementById("btnTraversee").classList.remove("selectionne");
    document.getElementById("btnCirculation").classList.remove("selectionne");
    document.getElementById("btnVisibilite").classList.remove("selectionne");
    document.getElementById("btnGlissant").classList.remove("selectionne");
    document.getElementById("btnSecAutre").classList.remove("selectionne");

    // Le bouton choisi devient vert
    if (valeur == "TRAVERSEE")
        document.getElementById("btnTraversee").classList.add("selectionne");

    if (valeur == "CIRCULATION")
        document.getElementById("btnCirculation").classList.add("selectionne");

    if (valeur == "VISIBILITE")
        document.getElementById("btnVisibilite").classList.add("selectionne");

    if (valeur == "GLISSANT")
        document.getElementById("btnGlissant").classList.add("selectionne");

    if (valeur == "AUTRE")
        document.getElementById("btnSecAutre").classList.add("selectionne");

    // Affiche ou masque la zone "Autre"

    if (valeur == "AUTRE") {

        document.getElementById("zoneAutreSecurite").style.display = "block";
        document.getElementById("securiteAutre").focus();
    }
    else {

        document.getElementById("zoneAutreSecurite").style.display = "none";
        document.getElementById("securiteAutre").value = "";
    }
}

function gererNuisance() {

    const valeur =
        document.getElementById("nuisances").value;

    if (valeur === "AUTRE") {

        document.getElementById("zoneAutreNuisance").style.display = "block";
        document.getElementById("autreNuisance").focus();

    } else {

        document.getElementById("zoneAutreNuisance").style.display = "none";
        document.getElementById("autreNuisance").value = "";
    }
}




let collecteInterrompue = verifierCollecteInterrompue();

if (collecteInterrompue) {

    afficherCollecteInterrompue(collecteInterrompue);

}
document
    .getElementById("btnFermerCollecte")
    .addEventListener(
        "click",
        fermerCollecteInterrompue
    );

document
    .getElementById("btnContinuerCollecte")
    .addEventListener("click", continuerCollecte);

  document
    .getElementById("btnSupprimerCollecte")
    .addEventListener(
        "click",
        supprimerCollecteInterrompue
    );  

document
    .getElementById("btnAnnulerInitialisation")
    .addEventListener(
        "click",
        fermerFenetreInitialisation
    );


function choisirAgglo(valeur) {

    document.getElementById("agglo").value = valeur;

    document.getElementById("btnHorsAgglo")
        .classList.remove("selectionne");
    document.getElementById("btnEnAgglo")
        .classList.remove("selectionne");

    if (valeur == "H")
        document.getElementById("btnHorsAgglo")
            .classList.add("selectionne");
    else
        document.getElementById("btnEnAgglo")
            .classList.add("selectionne");
}


function choisirCheminement(valeur) {

    document.getElementById("cheminement").value = valeur;

    document.getElementById("btnRevetu")
        .classList.remove("selectionne");
    document.getElementById("btnNonRevetu")
        .classList.remove("selectionne");

    if (valeur == "R")
        document.getElementById("btnRevetu")
            .classList.add("selectionne");
    else
        document.getElementById("btnNonRevetu")
            .classList.add("selectionne");
}



//==================================================
// Nouvelle collecte
//==================================================

function nouvelleCollecte() {

    reinitialiserVariables();
    reinitialiserTrace();
    reinitialiserWaypoints();
    reinitialiserGPX();
    reinitialiserInterface();

}

//--------------------------------------------------

function reinitialiserTrace() {

    if (traceMarcheur) {
        carte.removeLayer(traceMarcheur);
        traceMarcheur = null;
    }

}

//--------------------------------------------------

function reinitialiserWaypoints() {

    waypoints = [];

    numeroWP = 1;

    if (groupeWaypoints) {
       
        groupeWaypoints.clearLayers();
       
    }

}

//--------------------------------------------------

function reinitialiserVariables() {
// Waypoints
    numeroWP = 1;
    identifiantCollecte = null;
    collecteReprise = false;
    waypointCourant = null;

    // Distance parcourue
    distanceCollecte = 0;
    dernierPointCollecte = null;
    traceParcourue = [];
    mesuresAltimetriques = [];
    afficherDistanceCollecte();
}

//--------------------------------------------------

function reinitialiserGPX() {

    if (traceGPX && carte) {
        carte.removeLayer(traceGPX);
    }

    traceGPX = null;

    contenuGPX = null;

}

//--------------------------------------------------

function reinitialiserInterface() {

    document.getElementById("tdbCircuit").textContent = "-";
    document.getElementById("nbWaypoints").textContent = "0";
    document.getElementById("tdbPK").textContent = "0 m";
    document.getElementById("tdbEcart").textContent = "-- m";

   

}

// ==========================================
// Initialisation d'une nouvelle collecte
// ==========================================

function ouvrirFenetreInitialisation() {

    if (modeGPX.checked) {

        document.getElementById("nomCollecteInitial").value =
            nomBaseGPX + "_enrichi";

    } else {

        document.getElementById("nomCollecteInitial").value =
            nomTrace.value.trim();

    }

    document
        .getElementById("fenetreInitialisation")
        .classList.remove("cache");

}


function fermerFenetreInitialisation() {

    document
        .getElementById("fenetreInitialisation")
        .classList.add("cache");

}

function terminerCollecte() {

  let resume = "";

resume += "<p><b>Nom de la collecte :</b><br>" +
          nomCollecte + "</p>";

resume += "<p><b>Date :</b><br>" +
          new Date().toLocaleDateString("fr-FR") + "</p>";

resume += "<p><b>Nombre de waypoints :</b><br>" +
          waypoints.length + "</p>";

    document.getElementById("resumeFinCollecte").innerHTML = resume;

    document.getElementById("fenetreFinCollecte")
            .classList.remove("cache");


}


function continuerCollecte() {

    document
        .getElementById("fenetreFinCollecte")
        .classList.add("cache");

}


async function archiverCollecte() {

    const collecte = construireObjetCollecte();

    // =============================================
    // Calcul de l'altimétrie IGN
    // =============================================

    collecte.altimetrie = creerAltimetrieEnAttente();
    altimetrieCollecte = collecte.altimetrie;

    try {
        document.getElementById("btnArchiverCollecte").disabled = true;
        document.getElementById("btnArchiverCollecte").textContent = "Calcul IGN en cours…";

       collecte.altimetrie = await calculerAltimetrieIGN(
    collecte.traceParcourue || [],
    collecte.waypoints || []
);

        altimetrieCollecte = collecte.altimetrie;

    } catch (erreurAltimetrie) {

        console.warn("CDSI69 : calcul IGN différé.", erreurAltimetrie);

        collecte.altimetrie = creerAltimetrieEnAttente();
        collecte.altimetrie.message = erreurAltimetrie.message;
        altimetrieCollecte = collecte.altimetrie;

    } finally {

        document.getElementById("btnArchiverCollecte").disabled = false;
        document.getElementById("btnArchiverCollecte").textContent =
            "🏁 Terminer et archiver la collecte.";
    }

    // Conserver l'état altimétrique en cas d'échec
    // ultérieur de création du ZIP.
    sauvegarderCollecte();

    // =============================================
    // Création et export du ZIP unique
    // =============================================

    const contenuZip = await exporterCollecteZIP(collecte);

    // =============================================
    // Si le ZIP n'a pas pu être créé
    // =============================================

    if (!contenuZip) {

        alert(
            "⚠️ La collecte n'a pas été supprimée.\n\n" +
            "Le fichier ZIP n'a pas pu être créé.\n" +
            "La collecte reste sauvegardée sur ce téléphone."
        );

        return;
    }

    // =============================================
    // ZIP créé : collecte terminée
    // =============================================

   
alert(
    collecteReprise
        ? "✅ Cette collecte reprise a été actualisée !\n\n" +
          "Un nouveau fichier ZIP a été créé :\n\n" +
          "📦 " + collecte.nomCollecte + ".zip\n\n" +
          "Il contient les données complétées de votre collecte.\n\n" +
          "⚠️ Votre navigateur a conservé l'ancienne archive et a ajouté « (1) » au nom du nouveau fichier.\n\n" +
          "Conservez le nouveau fichier ZIP (celui qui porte « (1) ») et supprimez l'ancienne archive pour éviter toute confusion."
        :
          "✅ Cette collecte est terminée.\n\n" +
          "Le fichier suivant a été créé :\n\n" +
          "📦 " + collecte.nomCollecte + ".zip\n\n" +
          "Il contient :\n" +
          "• la sauvegarde CDSI69\n" +
          "• le fichier Excel\n" +
          "• le GPX enrichi\n" +
          "• les photos dans le dossier Photos"
          +
          (collecte.altimetrie.statut === "calcule"
              ? "\n\n- Le dénivelé IGN est calculé : D+ " +
                collecte.altimetrie.denivelePositif.toFixed(0) +
                " m / D− " +
                collecte.altimetrie.deniveleNegatif.toFixed(0) +
                " m.\n" +
                "d'après le modèle altimétrique IGN RGE ALTI.\n" +
                "Le calcul utilise un profil détaillé du parcours, avec un filtrage médian sur une fenêtre de 10 m pour limiter les petites irrégularités.\n" +
                "Ce résultat peut différer de ceux d’autres applications selon leurs sources d’altitude et leurs méthodes de calcul."
              : "\n⚠️ Le dénivelé IGN n’a pas pu être calculé. " +
                "Il reste en attente.\n" +
                "Vous pourrez lancer le calcul différé " +
                "en rouvrant le fichier ZIP avec une connexion Internet.")
);


    // =============================================
    // Téléchargement du ZIP
    // =============================================

    const url = URL.createObjectURL(contenuZip);

    const lien = document.createElement("a");

    lien.href = url;
    lien.download = collecte.nomCollecte + ".zip";
    lien.style.display = "none";

    document.body.appendChild(lien);
    lien.click();
    document.body.removeChild(lien);

    setTimeout(function() {
        URL.revokeObjectURL(url);
    }, 1000);

    // =============================================
    // Nettoyage après réussite
    // =============================================

    collecteActive = false;
    arreterSauvegardeAutomatique();
    collecteEnCoursPourEcran = false;

    await libererVerrouEcran();

    await nettoyerCollecteInterrompue();

    reinitialiserVariables();
    reinitialiserTrace();
    reinitialiserWaypoints();
    reinitialiserGPX();
    reinitialiserInterface();
    fermerFenetreFinCollecte();
    majInterface();

    document.getElementById("cdsi_preparation").style.display = "block";
    document.getElementById("cdsi_collecte").style.display = "none";

    document.getElementById("nomTrace").value = "";

    document.getElementById("nomGPX").textContent =
        "Aucun circuit sélectionné";
}



function fermerFenetreFinCollecte() {
    
    document.getElementById("fenetreFinCollecte")
            .classList.add("cache");
}

function calculerDenivele(trace) {
    // Compatibilité avec les éventuels appels existants.
    return calculerBilanAltimetrique(trace || []);
}

function calculerStatistiquesCollecte(collecte) {

    let denivele;

if (
    collecte.altimetrie &&
    collecte.altimetrie.statut === "calcule"
) {
    denivele = {
        denivelePositif: collecte.altimetrie.denivelePositif,
        deniveleNegatif: collecte.altimetrie.deniveleNegatif,
        altitudeMin: collecte.altimetrie.altitudeMin,
        altitudeMax: collecte.altimetrie.altitudeMax
    };
} else {
    denivele = calculerBilanAltimetrique(
        collecte.mesuresAltimetriques || []
    );
}

    let distanceAgglo = 0;
    let distanceHorsAgglo = 0;
    let distanceRevetu = 0;
    let distanceNonRevetu = 0;

    const waypoints = collecte.waypoints;

    for (let i = 0; i < waypoints.length - 1; i++) {

        const wpCourant = waypoints[i];
        const wpSuivant = waypoints[i + 1];

        const pkCourant = Number(wpCourant.pk);
        const pkSuivant = Number(wpSuivant.pk);

        // Ignorer un segment si l'un des deux PK est absent ou invalide
        if (
            wpCourant.pk === null ||
            wpCourant.pk === undefined ||
            String(wpCourant.pk).trim() === "" ||
            wpSuivant.pk === null ||
            wpSuivant.pk === undefined ||
            String(wpSuivant.pk).trim() === "" ||
            !Number.isFinite(pkCourant) ||
            !Number.isFinite(pkSuivant)
        ) {
            continue;
        }

        const distance = Math.abs(pkSuivant - pkCourant);

        if (wpCourant.agglo === "H") {
            distanceHorsAgglo += distance;
        } else {
            distanceAgglo += distance;
        }

        if (wpCourant.cheminement === "R") {
            distanceRevetu += distance;
        } else {
            distanceNonRevetu += distance;
        }

    }

    const distanceTotale =
        distanceAgglo + distanceHorsAgglo;

    const pourcentageAgglo =
        distanceTotale > 0
            ? distanceAgglo * 100 / distanceTotale
            : 0;
    const pourcentageHorsAgglo =
        distanceTotale > 0
            ? distanceHorsAgglo * 100 / distanceTotale
            : 0;

    const pourcentageRevetu =
        distanceTotale > 0
            ? distanceRevetu * 100 / distanceTotale
            : 0;

    const pourcentageNonRevetu =
        distanceTotale > 0
            ? distanceNonRevetu * 100 / distanceTotale
            : 0;

    return {

        distanceTotale,

        distanceAgglo,
        distanceHorsAgglo,

        distanceRevetu,
        distanceNonRevetu,

        pourcentageAgglo,
        pourcentageHorsAgglo,

        pourcentageRevetu,
        pourcentageNonRevetu,

        denivelePositif: denivele.denivelePositif,
        deniveleNegatif: denivele.deniveleNegatif,
        altitudeMin: denivele.altitudeMin,
        altitudeMax: denivele.altitudeMax

    };

}

function exporterExcel(collecte, pourZIP = false) {

    if (!collecte) {
        alert("Aucune collecte à exporter.");
        return;
    }

    if (!Array.isArray(collecte.waypoints)) {
        alert("Les waypoints de cette collecte sont introuvables.");
        return;
    }

    // Remettre les waypoints dans l'ordre de leur numéro
    collecte.waypoints.sort(function(a, b) {
        return Number(a.numero) - Number(b.numero);
    });

    // Recalculer la colonne "Entre deux"
    collecte.waypoints.forEach(function(wp, index) {

        if (index === 0) {
            wp.entrePas = 0;
            return;
        }

        const precedent = collecte.waypoints[index - 1];

        const pkCourant = Number(wp.pk);
        const pkPrecedent = Number(precedent.pk);

        if (
            wp.pk === null ||
            wp.pk === undefined ||
            String(wp.pk).trim() === "" ||
            precedent.pk === null ||
            precedent.pk === undefined ||
            String(precedent.pk).trim() === "" ||
            !Number.isFinite(pkCourant) ||
            !Number.isFinite(pkPrecedent)
        ) {
            wp.entrePas = "";
            return;
        }

        wp.entrePas = Math.abs(
            pkCourant - pkPrecedent
        );

    });

    // Calculer les statistiques après la remise en ordre
    const stats = calculerStatistiquesCollecte(collecte);
// Coordonnées GPS du premier WP non supprimé
const premierWP = collecte.waypoints.find(function(wp) {
    return wp.supprime !== true;
});

let coordonneesGPSPremierWP = "GPS du 1er WP : non disponible";

if (
    premierWP &&
    premierWP.latitude !== null &&
    premierWP.latitude !== undefined &&
    premierWP.longitude !== null &&
    premierWP.longitude !== undefined &&
    String(premierWP.latitude).trim() !== "" &&
    String(premierWP.longitude).trim() !== "" &&
    Number.isFinite(Number(premierWP.latitude)) &&
    Number.isFinite(Number(premierWP.longitude))
) {
    coordonneesGPSPremierWP =
      //  "GPS WP" + premierWP.numero + " : " +
      //  "Position GPS de départ" + premierWP.numero + " : " +
        "Position GPS de départ : " +
        Number(premierWP.latitude).toFixed(6) + ", " +
        Number(premierWP.longitude).toFixed(6);
}

    // Création du classeur
    const wb = XLSX.utils.book_new();

    // Tableau qui représentera la feuille
    const donnees = [];

    // -------------------------------------------------
// Statistiques de la collecte
// -------------------------------------------------

let nombrePhotos = 0;
let distanceAgglo = 0;
let distanceHorsAgglo = 0;
let distanceRevetu = 0;
let distanceNonRevetu = 0;

collecte.waypoints.forEach(function (wp, index) {

    if (wp.photos) {

        nombrePhotos += wp.photos.length;

    }

});


const distanceTotale =
    (collecte.distanceCollecte / 1000).toFixed(2);

const pourcentageAgglo =
    distanceTotale > 0
        ? distanceAgglo * 100 / distanceTotale
        : 0;

const pourcentageHorsAgglo =
    distanceTotale > 0
        ? distanceHorsAgglo * 100 / distanceTotale
        : 0;

const pourcentageRevetu =
    distanceTotale > 0
        ? distanceRevetu * 100 / distanceTotale
        : 0;

const pourcentageNonRevetu =
    distanceTotale > 0
        ? distanceNonRevetu * 100 / distanceTotale
        : 0;


    // ----- Titre -----

donnees.push([
    "CDSI69 - FICHE DE COLLECTE DU CIRCUIT DE RANDONNÉE : " +
    collecte.nomCollecte
]);

    // ----- Informations générales -----

   // ----- En-tête de la fiche -----

// =====================================================
// EN-TÊTE DE LA FICHE
// =====================================================

donnees.push([
    "Commune de départ : " +
    informationsCollecte.commune,
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "Date : " +
    new Date(collecte.dateSauvegarde)
        .toLocaleDateString("fr-FR")
]);

donnees.push([
    "Lieu de départ : " +
    informationsCollecte.lieu,
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    //coordonneesGPSPremierWP,
    "",
    "Version : " +
    collecte.version
]);

donnees.push([
    "Accès : " +
    informationsCollecte.acces,
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "Collecteurs : " +
    informationsCollecte.collecteurs
]);
donnees.push([
    coordonneesGPSPremierWP,
]);

// =====================================================
// SYNTHÈSE
// =====================================================

//donnees.push([]);

donnees.push([
    "📊 SYNTHÈSE DE LA COLLECTE"
]);


donnees.push([
    "Nombre de waypoints : " +
    collecte.waypoints.length,
    "",
    "",
    "",
    "",
    "",
    "",
    "D+ : " + stats.denivelePositif.toFixed(0) + " m / " +
    "D- : " + stats.deniveleNegatif.toFixed(0) + " m / " +
    "Altitude min. : " + (stats.altitudeMin == null ? "--" : stats.altitudeMin + " m") + " / " +
    "Altitude max. : " + (stats.altitudeMax == null ? "--" : stats.altitudeMax + " m")
]);

const distanceKm = stats.distanceTotale / 1000;

const tempsHeures =
    distanceKm / informationsCollecte.vitesse;

const heures =
    Math.floor(tempsHeures);

const minutes =
    Math.round((tempsHeures - heures) * 60);

const tempsEstime =
    heures + " h " +
    String(minutes).padStart(2, "0") +
    " min";

donnees.push([
    "Nombre de photos : " +
    nombrePhotos,
    "",
    "",
    "",
    "",
    "",
    "",
   "Temps estimé (" +
informationsCollecte.vitesse +
" km/h) : " +
tempsEstime
]);

donnees.push([
"Distance totale : " +
(stats.distanceTotale / 1000).toFixed(2) +
" km"
]);

donnees.push([
  "En agglomération : " +
  (stats.distanceAgglo / 1000).toFixed(2) +
  " km (" +
  stats.pourcentageAgglo.toFixed(1) +
  " %)",
  "",
  "",
  "",
  "",
  "",
  "",
  "Revêtu : " +
  (stats.distanceRevetu / 1000).toFixed(2) +
  " km (" +
  stats.pourcentageRevetu.toFixed(1) +
  " %)",
]);


donnees.push([
 "Hors agglomération : " +
 (stats.distanceHorsAgglo / 1000).toFixed(2) +
 " km (" +
 stats.pourcentageHorsAgglo.toFixed(1) +
 " %)",
 "",
 "",
 "",
 "",
 "",
 "",
 "Non revêtu : " +
 (stats.distanceNonRevetu / 1000).toFixed(2) +
 " km (" +
 stats.pourcentageNonRevetu.toFixed(1) +
 " %)"
]);


donnees.push([]);

donnees.push([
    "📍 DÉTAIL DES WAYPOINTS"
]);


donnees.push([]);

   donnees.push(COLONNES_EXCEL);

collecte.waypoints.forEach(function (wp, index) {
    // WP supprimé
    if (wp.supprime === true) {

        donnees.push([
            wp.numero,
            "WP supprimé par l'utilisateur",
            
        ]);

        return;
    }

    // WP normal

    // Altitude du WP
const altitudeIGN = collecte.altimetrie?.altitudesWaypoints?.find(
    resultat => String(resultat.numero) === String(wp.numero)
)?.altitude;

const altitudeWP =
    altitudeIGN != null && Number.isFinite(Number(altitudeIGN))
        ? Number(altitudeIGN)
        : wp.altitude != null && Number.isFinite(Number(wp.altitude))
            ? Number(wp.altitude)
            : null;

const wpPrecedent = index > 0 ? collecte.waypoints[index - 1] : null;

const altitudeIGNPrecedente = wpPrecedent
    ? collecte.altimetrie?.altitudesWaypoints?.find(
        resultat => String(resultat.numero) === String(wpPrecedent.numero)
    )?.altitude
    : null;

const altitudePrecedente =
    altitudeIGNPrecedente != null && Number.isFinite(Number(altitudeIGNPrecedente))
        ? Number(altitudeIGNPrecedente)
        : wpPrecedent && wpPrecedent.supprime !== true &&
            wpPrecedent.altitude != null && Number.isFinite(Number(wpPrecedent.altitude))
            ? Number(wpPrecedent.altitude)
            : null;

// Écart d'altitude entre les deux WP
const ecartAltitude =
    altitudeWP !== null &&
    altitudePrecedente !== null
        ? Number((altitudeWP - altitudePrecedente).toFixed(1))
        : "";

    donnees.push([
        wp.numero,
        wp.balisage === "Autre"
            ? wp.balisageAutre
            : wp.balisage,

        wp.agglo,
        wp.cheminement,

        wp.signaletique === "AUTRE"
              ? wp.signaletiqueAutre
            : wp.signaletique,

        wp.securite === "AUTRE"
            ? wp.securiteAutre
            : wp.securite,

        wp.nuisances === "AUTRE"
            ? wp.autreNuisance
            : wp.nuisances,

        wp.obsNuisance,
        wp.poiPov,
        wp.pasAPas,
        wp.pk,
        wp.entrePas,

        wp.photos
            .map(function(photo) {

                return (
                    photo.reference +
                    " : " +
                    photo.commentaire
                );

            })
                    .join("\n"),

        wp.latitude != null &&
String(wp.latitude).trim() !== "" &&
Number.isFinite(Number(wp.latitude))
    ? Number(Number(wp.latitude).toFixed(6))
    : "",

            wp.longitude != null &&
String(wp.longitude).trim() !== "" &&
Number.isFinite(Number(wp.longitude))
    ? Number(Number(wp.longitude).toFixed(6))
    : "",

           altitudeWP !== null
            ? Number(altitudeWP.toFixed(1))
            : "",

         ecartAltitude,

        wp.dateCreation
            ? new Date(wp.dateCreation).toLocaleString("fr-FR")
            : ""

    ]);

});     

// Ligne vide


// Création de la feuille

const ws = XLSX.utils.aoa_to_sheet(donnees);

// =====================================================
//1 - STYLES DE LA FEUILLE EXCEL
// =====================================================

// ----- Grand titre -----

const styleGrandTitre = {

    font: {
        bold: true,
        sz: 18,
        color: { rgb: "FFFFFF" }
    },

    fill: {
        patternType: "solid",
        fgColor: { rgb: "1F4E78" }
    },

    alignment: {
        horizontal: "center",
        vertical: "center"
    }

};

// ----- Titres de blocs -----

const styleTitreBloc = {

    font: {
        bold: true,
        sz: 13,
        color: { rgb: "FFFFFF" }
    },

    fill: {
        patternType: "solid",
        fgColor: { rgb: "1F4E78" }
    },

    alignment: {
        horizontal: "center",
        vertical: "center"
    }

};

// ----- Libellés -----

const styleLibelle = {

    font: {
        bold: true
    },

    alignment: {
        vertical: "center"
    }

};

// ----- Texte -----

const styleTexte = {

    alignment: {
        vertical: "center"
    }

};

// ----- Entête du tableau -----

const styleEnteteTableau = {

    font: {
        bold: true,
        color: { rgb: "FFFFFF" }
    },

    fill: {
        patternType: "solid",
        fgColor: { rgb: "4F81BD" }
    },

    alignment: {
        horizontal: "center",
        vertical: "center"
    }

};




// =====================================================
// 2 -  APPLICATION DES STYLES
// =====================================================

if (ws["A1"]) {
    ws["A1"].s = styleGrandTitre;
}

if (ws["A6"]) {
    ws["A6"].s = styleTitreBloc;
}

if (ws["A13"]) {
    ws["A13"].s = styleTitreBloc;
}
["A2","A3","A4","J2","J3","J4"].forEach(function(cellule){

    if (ws[cellule]) {
        ws[cellule].s = styleLibelle;
    }

});

[
"A7","H7",
"A8","H8",
"A9",
"A10","H10",
"A11","H11"
].forEach(function(cellule){

    if (ws[cellule]) {
        ws[cellule].s = styleTexte;
    }

});

[
    "A15","B15","C15","D15","E15","F15",
    "G15","H15","I15","J15","K15","L15","M15",
    "N15","O15","P15","Q15","R15"
].forEach(function(cellule){

    if (ws[cellule]) {
        ws[cellule].s = styleEnteteTableau;
    }

});

// =====================================================
// ALTERNANCE DES COULEURS DES LIGNES
// =====================================================

for (let ligne = 16; ligne <= 15 + collecte.waypoints.length; ligne++) {

    if (ligne % 2 === 0) {

        for (let colonne = 0; colonne <= 17; colonne++) {

            const cellule = XLSX.utils.encode_cell({
                r: ligne - 1,
                c: colonne
            });

            if (ws[cellule]) {

                ws[cellule].s = {
                    fill: {
                        patternType: "solid",
                        fgColor: { rgb: "D9EAF7" }
                    }
                };

            }
        }
    }
}

// =====================================================
// AFFICHAGE VERTICAL DES PHOTOS
// =====================================================

for (
    let ligne = 16;
    ligne <= 15 + collecte.waypoints.length;
    ligne++
) {

    const cellule = XLSX.utils.encode_cell({
        r: ligne - 1,
        c: 12
    });

    if (ws[cellule]) {

        ws[cellule].s = {
            alignment: {
                vertical: "top",
                wrapText: true
            }
        };

    }

}


// =====================================================
// FUSIONS DE LA FEUILLE EXCEL
// =====================================================

ws["!merges"] = [

    // Grand titre
   { s:{r:0,c:0}, e:{r:0,c:17} },    // A1:R1

    // Informations générales
    { s:{r:1,c:0}, e:{r:1,c:7} },    // A2:H2
    { s:{r:1,c:10}, e:{r:1,c:16} },  // K2:O2

    { s:{r:2,c:0}, e:{r:2,c:7} },    // A3:H3
    { s:{r:2,c:8}, e:{r:2,c:9} },    // I3:J3
    { s:{r:2,c:10}, e:{r:2,c:16} },  // K3:O3

    { s:{r:3,c:0}, e:{r:3,c:7} },    // A4:H4
    { s:{r:3,c:10}, e:{r:3,c:16} },  // K4:O4

    // Synthèse
   { s:{r:5,c:0}, e:{r:5,c:17} },    // A6:R6

    { s:{r:6,c:0}, e:{r:6,c:6} },    // A7:G7
    { s:{r:6,c:7}, e:{r:6,c:16} },   // H7:O7

    { s:{r:7,c:0}, e:{r:7,c:6} },    // A8:G8
    { s:{r:7,c:7}, e:{r:7,c:16} },   // H8:O8

    { s:{r:8,c:0}, e:{r:8,c:16} },   // A9:O9

    { s:{r:9,c:0}, e:{r:9,c:6} },    // A10:G10
    { s:{r:9,c:7}, e:{r:9,c:16} },   // H10:O10

    { s:{r:10,c:0}, e:{r:10,c:6} },  // A11:G11
    { s:{r:10,c:7}, e:{r:10,c:16} }, // H11:O11

    // Titre du tableau
  { s:{r:12,c:0}, e:{r:12,c:17} },  // A13:R13

    // Lignes vides
    { s:{r:4,c:0}, e:{r:4,c:16} },   // A5:O5
    { s:{r:11,c:0}, e:{r:11,c:16} }, // A12:O12
    { s:{r:13,c:0}, e:{r:13,c:16} }  // A14:O14

];

// =====================================================
// LARGEUR DES COLONNES
// =====================================================

ws["!cols"] = [
    { wch: 4 },   // A - n°WP
    { wch: 7 },   // B - Balisage
    { wch: 6 },   // C - Agglo
    { wch: 13 },   // D - Cheminement
    { wch: 12 },   // E - Signalétique
    { wch: 15 },  // F - Sécurité
    { wch: 20 },  // G - Nuisances
    { wch: 40 },  // H - Précision nuisance
    { wch: 40 },  // I - POI/POV
    { wch: 40 },  // J - Pas à pas
    { wch: 5 },   // K - PK
    { wch: 10 },   // L - Entre pas
    { wch: 40 },  // M - Photos
     { wch: 13 },  // N - Latitude
    { wch: 13 },  // O - Longitude
    { wch: 13 },  // P - Altitude
    { wch: 17 },  // Q - Écart altitude
    { wch: 22 }   // R - Date et heure de création
];


    XLSX.utils.book_append_sheet(
        wb,
        ws,
        "Collecte"
    );

 
if (pourZIP) {

    const contenuExcel = XLSX.write(
        wb,
        {
            bookType: "xlsx",
            type: "array"
        }
    );

    return new Blob(
        [contenuExcel],
        {
            type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        }
    );

}

XLSX.writeFile(
    wb,
    collecte.nomCollecte + ".xlsx"
);

}

document
    .getElementById("btnAide")
    .addEventListener("click", function () {

        window.open(
            "aide.html",
            "_blank"
        );

    });

   document
    .getElementById("btnFondCarte")
    .addEventListener("click", function () {

        if (carte.hasLayer(fondPlanIGN)) {

            carte.removeLayer(fondPlanIGN);
            fondOSM.addTo(carte);

            this.textContent = "🌍 OpenStreetMap";

        } else {

            carte.removeLayer(fondOSM);
            fondPlanIGN.addTo(carte);

            this.textContent = "🗺️ Plan IGN";

        }

    }); 

    // =====================================
// ÉCRAN CARTES HORS CONNEXION
// =====================================

document.getElementById("btnCartesHorsLigne")
    .addEventListener("click", function () {

        prep.style.display = "none";
        collecte.style.display = "none";

        document.getElementById("cdsi_cartes").style.display = "block";

        // Création de la carte IGN hors connexion
        initialiserCarteHorsLigne();

        // Ajustement de la carte après son affichage
        setTimeout(function () {
            carteHorsLigne.invalidateSize();
        }, 200);

    });


// Retour à l'accueil depuis les cartes hors connexion

document.getElementById("btnRetourCartes")
    .addEventListener("click", function () {

        document.getElementById("cdsi_cartes").style.display = "none";

        prep.style.display = "block";

        majInterface();

    });

    // -------------------------------------------------
// SERVICE WORKER
// -------------------------------------------------

if ("serviceWorker" in navigator) {

    window.addEventListener("load", function () {

        navigator.serviceWorker.register("./service-worker.js")

            .then(function () {

                console.log("Service Worker enregistré");

            })

            .catch(function (erreur) {

                console.error(
                    "Erreur Service Worker :",
                    erreur
                );

            });

    });

}