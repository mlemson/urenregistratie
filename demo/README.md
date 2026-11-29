# Boekuur — interactieve bedrijfsdemo

Open https://boekuur.nl/demo/ (of https://mlemson.github.io/urenregistratie/demo/). Geen account of installatiecode nodig.

## Demonstratie in 5–10 minuten

1. Open de demo: het bedrijfsdashboard is direct gevuld met drie medewerkers, vier projecten, twee klanten en uren uit de afgelopen maanden. De gegevens schuiven mee met de huidige datum.
2. Kies bij **Bekijken als** de eigenaar Thomas. Bekijk de bedrijfsbrede uren, projectkaarten, open uren en budgetten. Klik op een maand of project voor details.
3. Maak onder Projecten een fictief project aan, inclusief klant, tarief en budget.
4. Wissel naar Mark (Medewerker). Open Agenda, klik of sleep in de agenda, vul activiteit, uren en eventueel fictieve kilometers in. Bewaar, wijzig of verwijder de registratie. Een medewerker ziet alleen eigen uren en geen tarieven, klanten of declaraties.
5. Wissel naar Lisa (Administratie) of Thomas. Kies Alle medewerkers; de nieuwe uren zijn zichtbaar. Maak onder Declaraties een concept, markeer het als verzonden of laat het vervallen. Dit verstuurt geen factuur.
6. Als eigenaar: open Meer → Medewerkers. Een fictieve uitnodiging voegt direct een lokaal testaccount toe, dat ook in de rolkeuze verschijnt; er wordt geen e-mail verstuurd. Gebruik uitsluitend voorbeeldadressen (bijvoorbeeld collega@example.invalid).
7. Open Meer → Instellingen: test opties, donkere modus, bedrijfsnaam en activiteiten. Download eventueel het fictieve Excel-overzicht.
8. Klik **Demo herstellen** of vernieuw de pagina om alle wijzigingen te wissen.

## Architectuur

- demo/index.html laadt dezelfde bestaande agenda, CSS en team.js als de bedrijfsomgeving.
- demo-api.js geeft de frontend een lokaal API-contract en tijdelijke fictieve data. Elke nieuwe tab heeft een eigen, lege runtime; geen localStorage, sessionStorage, cookies, D1 of STACK voor demo-inhoud. Rolwisselingen zijn simulaties, geen echte authenticatie.
- De demo schakelt de netwerk-API uit. De HTML-CSP verbiedt connect-verzoeken en echte form submits; externe Excelbibliotheek wordt zoals in de bestaande frontend via de SheetJS-CDN geladen. De demo heeft internet nodig om de pagina en die bibliotheek op te halen.
- Geen echte uitnodigingen, aanmeldingen, routeberekeningen, STACK-back-ups of betalingen. Een route levert alleen een vaste fictieve voorbeeldafstand (12,5 km enkele reis, 25 km retour). Gegevens mogen niet als officiële administratie of bewijs van fiscale juistheid worden gebruikt.
- De oorspronkelijke STACK-route op / blijft behouden. Er is een demo-link op /, /starten.html en /bedrijfsomgeving/. De productieconfiguratie en de bestaande testdatabase worden niet aangepast.

## Tests en browseracceptatie

Vanaf de repository-root: `node demo/demo-api.test.cjs`.

De tests dekken de startgegevens, CRUD, rollen, datum/tijd, declaratie-allocaties, terugdraaien van concepten, fictieve uitnodigingen, isolatie van instanties en persoonlijke voorkeuren, exports, reset en blokkade van externe opslag. Ze bewijzen niet dat de echte server de rollen afdwingt.

Controleer na publicatie in een echte browser:
- Desktop en mobiel; menu, agenda, slepen, registratie en bewerken.
- Wisselen van eigenaar, administratie en medewerker, inclusief de medewerkerfilter.
- Conceptdeclaratie, export (Excel opent), nieuwe medewerker, donkere modus, reset en een tweede tab.
- DevTools Network: geen verzoeken naar de Worker, STACK, route- of maildiensten bij gebruik van de demo; alleen statische assets inclusief SheetJS.
- Bestaande / en /bedrijfsomgeving/ blijven openen en gebruiken hun eigen bestaande aanmelding.

Voor een echte pilot met meerdere fysieke gebruikers op verschillende apparaten blijft een apart fictief testbedrijf op de D1-Worker noodzakelijk. Voor productie zijn de afzonderlijke productiedatabase, e-mailverificatie, herstel en beveiligingsacceptatie nodig; zie de hoofd-README. Deze demo creëert die niet.
