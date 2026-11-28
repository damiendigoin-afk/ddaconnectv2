# Recette Faurie AutoConnect — Castels

28 novembre 2026. Reprise du paramétrage `cb2d42a`, dans le projet existant.

## Livraison

- Dans Paramètres API : **Accès enregistré** distinct de **Catalogue vérifié : À tester** ; boutons **Tester la connexion** et **Rechercher une référence**, type Pièce Renault/Pneu, six témoins et référence libre.
- Témoins affichés comme repères historiques non relus, candidats 149566215R / 8200650777 identifiés comme à confirmer. Les montants observés restent exclusivement dans les fixtures de test, jamais injectés dans les réponses applicatives.
- Normalisation des espaces extérieurs et de la casse, conservation des zéros initiaux, recherche bornée à 60 caractères alphanumériques/tirets.
- Diagnostic avec provenance (contrôle serveur DDA / validation locale / simulation), site, étape, heure, durée, HTTP fournisseur quand disponible ; aucune saisie locale présentée comme réponse Faurie.
- Contrat d'affichage séparant référence et désignation fournisseur, achat, catalogue, vente DDA avec provenance et base, disponibilité/quantité/délai/périmètre et détails pneus. Aucun montant DDA déduit du catalogue ; absence de prix DDA = Non disponible. HT/TTC et saison jamais supposés depuis les repères.
- Classification locale des réponses simulées : 200 public/login distinct du catalogue authentifié, référence exacte/remplacement/vide explicite, 400/401/403/429/5xx, expiration, réponse inexploitable, contrôle anti-robot explicite (400/403 seuls ne prouvent pas un CAPTCHA).
- Chargement, verrou anti-double-clic, délai serveur 10 secondes et attente écran 15 secondes ; résultat effacé au changement de référence/type. Composant réinitialisé par site + date d'enregistrement des accès : changement/suppression d'accès remet À tester. Aucun statut positif de catalogue persisté puisqu'aucune lecture authentifiée n'est possible.

## Résultat réel

**Accès Castels réellement enregistré. Aucun accès catalogue serveur pris en charge/documenté.**

La vérification d'existence n'a lu ni identifiant, ni mot de passe, ni données chiffrées. Les boutons appellent les fonctions du serveur DDA, après les contrôles existants : session gérée, utilisateur actif, rôle `manager`, visibilité du site Castels actif sous RLS, droit explicite d'accès à ce site. Le statut lit uniquement `updated_at` dans le coffre.

Le serveur retourne **Consultation catalogue indisponible**, étape **configuration**, HTTP fournisseur **non communiqué**, article **absent**, origine **server**, heure/durée réelles. Ce n'est ni un échec d'authentification Faurie ni une simulation de connexion réussie : **aucune requête Faurie n'est envoyée**.

Sous le compte autorisé du demandeur, dans le navigateur de test :
- Test connexion → diagnostic serveur bloqué, accès enregistré confirmé.
- Six références → chacune envoyée au serveur DDA, chacune bloquée avant consultation fournisseur.
- Relance d'un pneu et d'une pièce → nouveau contrôle serveur et diagnostic reçus.
- ` 00123r ` → `00123R` dans le résultat réel, zéros conservés.
- Saisie invalide → validation locale distincte, sans consultation.
- Changement de référence → ancien diagnostic effacé.
- Double clic → une seule requête DDA, chargement visible et bouton désactivé (latence réseau locale temporairement retardée de 600 ms, pas de faux résultat).
- Rechargement → accès conservé, catalogue À tester. Vérification visuelle ordinateur et mobile 393 × 706 ; pas de débordement horizontal ni erreur JavaScript observée.

## Tests locaux simulés

Fixtures explicitement marquées **SIMULATION LOCALE**, dans `src/lib/__tests__/fixtures/faurie-recipe.ts`, hors écran utilisateur et hors appel fournisseur. Quatre repères reprennent exactement les montants/quantités du cahier des charges, en EUR, base fiscale inconnue. Les deux candidats conservent prix et stock inconnus et ne sont pas confirmés au catalogue.

Tests de règles : six références, suffixe et zéros, indices 95V/95H, stock 0 sans effacer le prix, stock inconnu sans inventer de quantité, exact/remplacement, vide explicite/incomplet, absence de désignation et prix DDA, preuves de session/catalogue, erreurs HTTP et anti-robot, deadline. Tests des fonctions : droits/session/site, Lalinde refusé, coffre non écrit, aucun réseau fournisseur, blocage avec ou sans accès configuré.

Résultat final de la suite serveur consigné dans le retour de livraison. Compilation automatique et contrôles navigateur ne constituent pas une recette du catalogue Faurie.

## Ce qui manque exactement

1. **Mode officiel de consultation serveur autorisé par Faurie / Reynolds & Reynolds** : API/export autorisé ou automatisation du portail expressément prise en charge ; le couple utilisateur/mot de passe enregistré ne définit pas ce protocole.
2. **Contrat de lecture** : URL/hôte/chemins autorisés, méthodes HTTP, champs et en-têtes de connexion/recherche, schéma de réponse, preuve d'authentification et d'accès au catalogue du compte Castels, contraintes SSO/MFA éventuelles. Aucun chemin/paramètre n'est deviné.
3. **Sens des données** : base HT/TTC des deux prix, devise, promotions, périmètre/quantité/délai de stock, remplacement de références. Les observations EUR ne prouvent pas HT/TTC.
4. **Validation manuelle des deux candidats et du cas introuvable dans le portail Castels** ; nouvelles observations contemporaines des six recherches pour consigner les écarts.

Les accès existants restent dans l'entrée sécurisée. Si le protocole officiel requiert d'autres credentials, les configurer uniquement par les réglages sécurisés adaptés à ce protocole, jamais dans le chat. Aucun cookie de navigateur personnel récupéré, aucun contrôle anti-robot contourné.

Le tarif de vente DDA ne peut pas être déterminé pour une référence Faurie non consultée : aucune référence fournisseur n'est liée par supposition à un tarif local. La formule pneus existante `priceTireLine` reste intacte ; elle exige une base HT et une marge applicables réellement établies. L'adaptation à une source officielle et le raccordement lecture seule au tarif/règle local devront être éprouvés lors de la levée du blocage, sans créer d'offre ni de devis.

## Isolation / publication

Aucune modification de panier, commande, devis fournisseur, devis interne, Top Prix, données métier ou accès Lalinde. Les deux nouvelles fonctions ne font que des lectures de contrôle ; pas d'écriture de résultat de recette, aucun log de secrets, aucun déchiffrement ajouté. Pas de migration ni de nouveaux droits ; protections du paramétrage conservées.

Publication vérifiée par l'outil de statut : site déjà publié, **dernière publication 16/11/2026 à 11:37:23 UTC**, changements non publiés présents. **Aucune publication exécutée pendant cette demande.** Le déploiement reste à l'appel dédié du demandeur ; publier ce code ne lèvera pas le blocage de consultation.

## Coût

L'outil a mesuré 5,40 crédits à 16:23 UTC pour cette demande en cours. Le dernier relevé exact est donné dans la réponse finale, mais le coût définitif après clôture n'est pas accessible pendant l'exécution. Aucun appel IA métier ou appel fournisseur Faurie ; coûts de fonctionnement Cloud exclus de ce relevé.