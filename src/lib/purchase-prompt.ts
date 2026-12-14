/**
 * Consignes de lecture des documents d'achat (commande, BL, facture) : module pur, partagé par les fonctions serveur
 * et testable. Génériques : aucune règle propre à un fournisseur.
 */
export const PURCHASE_VISION_RULES = `LECTURE VISUELLE DES COLONNES (obligatoire) :
- supplier = raison sociale imprimée en EN-TÊTE (souvent en haut à gauche, près du logo) ; supplier_info = adresse, CP, ville, site web, TVA intracom, SIRET de l'émetteur (en-tête ou pied de page).
- delivery_note_number : numéro qui suit « (Duplicata de) bon de livraison n° X du JJ/MM/AAAA » ; document_date = la date de CE libellé.
  Une ligne du tableau « ** BL 123456 DU JJ/MM/AAAA ** » est une référence BL source : mets-la dans secondary_refs, JAMAIS dans delivery_note_number, et ce n'est JAMAIS une ligne article.
- Pour chaque ligne article : reference (code pièce COMPLET tel qu'imprimé dans sa colonne, sans espaces, zéros et chiffres de tête compris — « 208A09670R » ou « 208 A09670R » se lit 208A09670R, jamais A09670R avec une quantité 208 —, distinct de la désignation : ne retire ni n'absorbe aucune lettre de la désignation), label, quantity (colonne Qté),
  gross_unit_price (tarif / prix brut HT unitaire si visible), discount_pct (remise %), amount (montant NET HT de la ligne), unit_price (= amount / quantity), vat_pct (taux TVA de la ligne), amount_ttc (si visible).
- La colonne TVA (ex. 20) n'est JAMAIS la quantité. Ne concatène JAMAIS la remise et un montant (45,00 % puis 109,88 => discount_pct 45, amount 109.88).
- total_ht, vat_amount, total_ttc : bloc des montants en bas (« Montant HT », « TVA », « Net à payer / TTC »), jamais le total hors remise.
- or_number / plate : uniquement s'ils sont imprimés ; n'invente jamais d'OR ni d'immatriculation.
- FACTURE : invoice_number = numéro qui suit « (Duplicata) Facture n° X du JJ/MM/AAAA » ; document_date = la date de CE libellé.
  Jamais une date de paiement, d'échéance, de règlement ni « L.C.R. » comme document_date ; jamais une date (ex. 10/2026) comme numéro.
- supplier = nom COMPLET de l'établissement émetteur tel qu'imprimé (ex. enseigne + ville), jamais réduit au nom du groupe.
- Chaque ligne porte line_kind : "part" (pièce), "fee" (PORT, frais de port, emballage, transport : garde-la avec son montant, elle compte dans les totaux), "info" (ligne d'information).
  variant_code = code complément imprimé à côté de la référence (ex. « MX3 ») ; il n'est JAMAIS collé à la référence.
- La colonne TVA (ex. 20) ou un CODE TVA (1, 2, 3…) imprimé en fin de ligne n'est JAMAIS la quantité. La remise (« Rem », « Rem sup ») n'est JAMAIS un prix.
  Colonnes « Qté / P.U. / Rem / Montant » : quantity = Qté, gross_unit_price = P.U. brut, discount_pct = Rem, amount = Montant net HT, unit_price = amount / quantity (8 × 0,66 − 15 % = 4,48 => unit_price 0.56).
- Désignation sur plusieurs lignes : recolle-la en entier dans label. Un nom de client, de vendeur, une adresse, un SIRET, un IBAN, un tampon ou une annotation imprimés dans le tableau ne sont JAMAIS une ligne article ni une partie de la désignation.
- Préfixe de marque devant la référence (« HYU 86350GX000 ») : reference = le code pièce seul (86350GX000), suffixe compris (86512GX000CA) ; ne confonds pas O et 0, ni 8 et S, dans un code pièce.
- Section « Références en attente », « Reliquat », « Reste à livrer », « En commande », « Non livré » : ces articles ne sont NI livrés NI facturés. Ne les mets JAMAIS dans lines ; recopie seulement leurs codes dans "pending_refs":[].
- customer_or_site = raison sociale ET adresse complète du destinataire (client livré / facturé) telles qu'imprimées, code postal et ville compris.
- customer_reference = « Référence client », « Votre référence », « Repère » recopié EN ENTIER tel qu'imprimé (lettres et chiffres, ex. KMHB15126TW05), jamais tronqué ; or_number seulement si ce repère est purement numérique.
- document_date = date imprimée du document, jamais la date de numérisation, de réception ni d'échéance. Numéros de document recopiés EN ENTIER (4202168, jamais 4202).
- PDF numérisé : lis l'IMAGE de chaque page ; le texte incrusté par le scanner peut être faux.
- PLUSIEURS DOCUMENTS DANS LE MÊME FICHIER (numéros ou dates de document différents selon les pages) : n'additionne et ne mélange JAMAIS leurs lignes. Renvoie alors
  "documents":[{"doc_kind":"bl|facture|commande","document_number":null,"document_date":null,"pages":[1],"customer_reference":null,"lines":[…],"total_ht":null,"vat_amount":null,"total_ttc":null}]
  avec une entrée par document, laisse "lines" vide au premier niveau, et regroupe dans UNE seule entrée toutes les pages portant le même numéro (« Page 1 », « Page 2 » d'une même facture). Un seul document : pas de "documents".
- Ajoute "secondary_refs":[] au JSON. null pour tout champ illisible.`;

export const PURCHASE_DOC_PROMPT = `Tu lis un document d'achat de pièces automobiles (France) : bon de commande, confirmation de commande,
capture d'écran d'un site fournisseur, bon de livraison (BL) ou facture. Formats et mises en page variés, photo possible.
Réponds STRICTEMENT en JSON :
{"doc_kind":"commande|bl|facture|autre|null","supplier":null,"supplier_info":null,"document_number":null,"document_date":null,
"order_reference":null,"delivery_note_number":null,"invoice_number":null,"or_number":null,"plate":null,"plate_printed":false,
"customer_or_site":null,"customer_reference":null,
"lines":[{"reference":null,"label":null,"quantity":null,"unit_price":null,"client_price":null,"amount":null,"delay":null,"isolated_number":null}],
"total_ht":null,"vat_amount":null,"total_ttc":null,"handwritten_notes":null}
- supplier : le vendeur qui émet le document (libellés possibles : « Distributeur », « Fournisseur », « Vendeur », en-tête/logo émetteur). JAMAIS le client/garage destinataire.
- supplier_info : coordonnées de l'ÉMETTEUR uniquement, telles qu'imprimées (en-tête/pied de page) : {"address","postal_code","city","phone","email","website","siret","vat_number"} ; champ absent = omis ; null si rien.
- order_reference : numéro de commande fournisseur (« Commande n° », « N° de commande »).
- or_number : numéro d'OR / dossier atelier (« Repère commande », « Votre référence », « Réf. client », « N° OR »), chiffres uniquement.
  Ne pas confondre avec « N° client » ni « Compte de facturation ». Si ce repère (« Mes références », « Véhicule »…) est une
  IMMATRICULATION (ex. HG 732 GH), la mettre dans plate avec plate_printed=true et laisser or_number à null.
- Annotation « Commande *gp747ta // tclass // 50912 » : un segment en forme d'immatriculation (même compacte/minuscule) => plate « GP-747-TA » (plate_printed=true) ;
  un segment de 5-6 chiffres => or_number ; le texte intermédiaire (modèle, « tclass ») n'est ni OR ni order_reference. « BL 432112 » et « Client 03337 » ne sont JAMAIS l'OR.
  Sans segment numérique (ex. « Commande *dg893tk // berlingo ») : or_number = null, n'invente jamais d'OR. Ligne « Réf Désignation Qté Brut Remise% Net » : unit_price = NET (ex. 746,96 −23 % => 575,16), jamais le brut ni la remise.
- Colonnes « Brut / Remise % / Net » : unit_price = prix NET unitaire (ex. brut 101,67, remise 30,00 %, net 71,17 => 71.17) ; jamais le taux de remise ni un montant comme référence.
  Référence espacée (« A 420 420 62 00 ») => recopiée sans espaces.
- isolated_number : nombre imprimé SEUL, sans libellé, sur une ligne sous la désignation de l'article (souvent 5 chiffres = dossier atelier). null sinon.
- lines : une entrée par article (« Réf », « Désignation », « Qté »). unit_price = prix d'achat NET unitaire HT ;
  client_price = « Prix client », « Prix public », prix catalogue (ne pas le mettre dans unit_price) ; amount = montant net HT de la ligne.
- plate au format AB-123-CD et plate_printed=true UNIQUEMENT si une immatriculation est réellement imprimée ; sinon plate=null.
- customer_or_site : nom/adresse du client livré ou facturé (garage destinataire).
- delay : délai / date de livraison tel qu'écrit. Dates ISO YYYY-MM-DD. Nombres avec un point décimal.
Mets null pour tout ce qui n'est pas lisible. N'invente aucune ligne, aucun prix, aucune référence.
${PURCHASE_VISION_RULES}
Réponds directement avec le JSON compact, sans explication ni raisonnement.`;

export const LINES_RECHECK_PROMPT = `Relis UNIQUEMENT le tableau des articles et le bloc des montants de ce document d'achat (France).
Réponds STRICTEMENT en JSON compact : {"lines":[{"line_kind":"part","reference":null,"variant_code":null,"label":null,"quantity":null,"gross_unit_price":null,"discount_pct":null,"amount":null,"unit_price":null,"vat_pct":null,"amount_ttc":null}],"total_ht":null,"vat_amount":null,"total_ttc":null}
Lis colonne par colonne : Qté, tarif HT, remise %, montant HT, TVA %, TTC. La TVA n'est JAMAIS la quantité ; ne concatène jamais remise et montant ;
référence et désignation séparées sans perdre de lettre. Les lignes « ** BL … DU … ** » ne sont pas des articles. PORT / frais de port = line_kind "fee" (avec son montant).
Un code TVA (1, 2, 3) n'est jamais une quantité ; les articles d'une section « Références en attente / Reliquat / Reste à livrer » ne sont pas des lignes. null si illisible.`;
