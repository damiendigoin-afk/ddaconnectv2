# Devis pneus interne — préchargement et bascule

Base : `ad151a2`, dernier commit prêt présent au début de l’intervention.

## Livraison
- Consultation prioritaire du mode choisi (manuel ou défaut du site), puis lancement des autres sources éligibles sans attendre sa réponse.
- Résultat du fournisseur choisi affiché dès sa disponibilité. Changer de fournisseur réutilise uniquement les réponses normalisées en mémoire : aucune recherche supplémentaire par bascule ou rotation.
- Sources : CentralePneus, catalogue local, Districash avec site ; Faurie uniquement Castels (`castillon`) avec contrôle serveur existant conservé. Aucun repli de compte.
- CentralePneus conserve la couverture existante Top Prix : deux lectures toutes marques été/4 saisons et une lecture des marques paramétrées/demandée dans une seule consultation logique. Ces lectures ne sont pas répétées pour les autres modes. Le mode CentralePneus conserve son catalogue local complémentaire.
- Top Prix réutilise exactement ces réponses et le classement pur extrait du moteur existant, sans modification de compatibilité, stocks, tarifs ou classes.
- États en cours/prêt/indisponible, sources manquantes visibles, délai écran borné à 60 secondes par source, aucune relance ajoutée. Les limites/temporisations serveur existantes restent en place.
- Critères/site figés à chaque chiffrage. Changement de critères/site ou nouvelle recherche invalide les anciennes réponses. Repère et marge conservés lors des bascules ; alternatives mémorisées par mode sur cette recherche.

## Enregistrement et documents
- Une création automatique par chiffrage utilisateur, puis remplacement des offres du même devis lors d’une sélection affichée explicite.
- Aucun enregistrement des résultats de fournisseurs en arrière-plan. Écritures sérialisées, dernières modifications repère/marge regroupées, création incertaine jamais retentée automatiquement.
- Mode retenu ajouté comme métadonnée facultative dans les offres JSON existantes, sans migration. Les anciens devis restent lisibles ; leurs informations absentes ne sont pas inventées.
- Historique restitue dernier mode, repère, marge, offres. Le PDF utilise le même instantané affiché ; ouverture suspendue si changement concurrent ou sauvegarde non confirmée.
- Top Prix partiel porte « Comparaison provisoire » : pas d’impression, de création ni de mise à jour tant que toutes les consultations ne sont pas terminées/échouées. Ses alternatives sont activées à la fin pour ne pas figer une sélection pendant le classement.
- Masquage entrée de gamme, libellés complets, références Faurie et exclusions des actions fournisseur du PDF préservés.

## Vérification
- **119 tests réussis / 11 fichiers**, dont 13 nouveaux tests préchargement/sauvegarde ; tests prix, conformité, alternatives, Faurie, défaut site, Top Prix, masquage et extraction PDF.
- Compilation automatique : dernière entrée `build OK`.
- Navigateur connecté, données et écritures entièrement interceptées/simulées, aucune écriture métier réelle :
  - Faurie affiché et une création simulée avant déblocage de CentralePneus ;
  - Top Prix partiel sans écriture supplémentaire ni impression ;
  - cinq appels fournisseur simulés (Faurie ×1, Districash ×1, CentralePneus ×3), zéro appel supplémentaire après bascules ;
  - panne Districash isolée, autres offres intactes ;
  - une seule création simulée puis mises à jour du même identifiant ;
  - bascules Catalogue local/Faurie/Top Prix avec repère et marge +10 % conservés ;
  - historique relu et PDF généré avec les modèles/référence/repère/montants exactement issus du dernier écran ;
  - contrôle téléphone 390 × 844 sans débordement ; changement de site efface la session et retire Faurie ;
  - zéro erreur d’exécution navigateur.

## Limites et publication
- Pas de nouvelle consultation fournisseur réelle, ni devis client créé/modifié pour cette recette.
- Les consultations serveur déjà engagées peuvent finir après invalidation ; leurs résultats ne sont plus appliqués et aucun retry n’est déclenché.
- Aucune modification du tour véhicule, devis public, portail fournisseur, panier, commande ou configuration site ; extraction pure du classement partagé uniquement.
- Aucun déploiement demandé ou lancé. Aucune migration nécessaire pour ce lot. Publication laissée à la commande dédiée de Damien.
- Coût chat mesuré avant finalisation : **11,10 crédits**, relevé provisoire excluant les éventuels crédits de fin d’intervention et les coûts d’exécution de l’app.