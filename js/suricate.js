/*
 * CDSI69 - Module Suricate
 * Première étape : ouverture et fermeture de la fenêtre indépendante.
 * Aucun signalement n'est encore enregistré ou transmis.
 */

(function () {
    "use strict";

    const boutonOuvrir = document.getElementById("btnOuvrirSuricate");
    const boutonFermer = document.getElementById("btnFermerSuricate");
    const fenetreSuricate = document.getElementById("fenetreSuricate");

    if (!boutonOuvrir || !boutonFermer || !fenetreSuricate) {
        console.error("Module Suricate : éléments de l'interface introuvables.");
        return;
    }

    boutonOuvrir.addEventListener("click", function () {
        fenetreSuricate.classList.remove("cache");
    });

    boutonFermer.addEventListener("click", function () {
        fenetreSuricate.classList.add("cache");
    });
})();
