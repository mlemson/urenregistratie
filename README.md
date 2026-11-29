# LA · Uren en kilometers

De hoofdwebsite `https://mlemson.github.io/urenregistratie/` is de bestaande STACK-registratie, nu met dashboard en zijmenu. De gebruiker logt in met de bestaande toegangscode. Alle registraties, projecten en declaraties blijven in het Excel-moederbestand op STACK; er wordt **niet** overgeschakeld naar de afzonderlijke D1-testdatabase. De bestaande werkmap wordt alleen na aanmelden geladen en bij wijzigingen met een ETag-versiecontrole teruggeschreven. Een back-upbranch van de eerdere interface is `backup/stack-voor-dashboard-20261122`.

Onder **Instellingen → Extra functies** zijn klantenbeheer, jaarbudgetten, waarschuwingen vanaf 80%, stopwatch, registraties herhalen en donkere modus optioneel. Uitschakelen verwijdert geen informatie. Nieuwe klanten worden in het tabblad `Klanten` van hetzelfde jaarbestand bewaard; projectbudgetten en klantverwijzingen zijn extra kolommen in `Projecten`. Bestaande Excel-bestanden zonder deze velden blijven leesbaar. Het budget in de STACK-versie geldt voor het **geselecteerde jaarbestand**, niet automatisch over meerdere jaren. Een eurobudget geeft een indicatie op basis van uren × huidig uurtarief, geen facturatie of gemaakte kosten. De stopwatch bewaart metingen alleen lokaal totdat je ze als urenregistratie bevestigt.


## Bedrijfsomgeving op hetzelfde GitHub-adres

De oorspronkelijke Excel/STACK-registratie blijft op [`/urenregistratie/`](https://mlemson.github.io/urenregistratie/) staan. De nieuwe versie met medewerkeraccounts en een gedeeld projectdashboard is via [`/urenregistratie/bedrijfsomgeving/`](https://mlemson.github.io/urenregistratie/bedrijfsomgeving/) bereikbaar; een link in de kop van de oorspronkelijke app wijst ernaartoe. GitHub Pages host alleen de statische interface. De API wordt via het beveiligde Cloudflare Worker-adres aangeroepen en bewaart gegevens in D1; API-adressen zijn openbaar, maar de toegangsgegevens zijn nooit in deze repository opgenomen.

**Inloggen:** bestaande teamaccounts gebruiken hun bedrijfscode, e-mailadres en persoonlijke wachtwoord. Een STACK-toegangscode werkt hier niet. De URL van de team-Worker wordt automatisch ingevuld en niet getoond. De oorspronkelijke STACK-data en de gegevens uit de D1-*testdatabase* zijn nog niet gemigreerd of samengevoegd. Gebruik de bedrijfsomgeving nog niet als enige officiële administratie voordat er een afzonderlijke productieopslag, back-ups en een gecontroleerde migratie zijn ingesteld.


Webapp voor Lemson Architecten. Geschikt voor actuele Windows- en macOS-browsers en voor GitHub Pages. De bestanden van klanten worden **niet** met de website gepubliceerd.

## Agenda

De standaardweergave is een compacte **werkweek** (maandag t/m vrijdag), met een keuze voor dag, volledige week of maand. Projecten krijgen een herkenbare kleur, dagtotalen en het weektotaal blijven zichtbaar. Klik op een registratie om deze in één venster te wijzigen.

**Met de muis registreren:** klik op een leeg halfuur voor een voorgesteld tijdvak van één uur, of houd de muisknop ingedrukt en **sleep** in dezelfde dagkolom om een tijdvak van bijvoorbeeld 09:00–11:00 te selecteren. Een gekleurde selectie toont de exacte duur voordat het invoervenster opent. Pas na **Bewaren** worden de uren toegevoegd. Op aanraakschermen werkt gewoon aantikken; slepen is bedoeld voor muis/pen.

**Oude uren zonder tijd:** deze verschijnen als **gestreepte indicatieve blokken vanaf 08:00**, binnen dezelfde dag achter elkaar. Zo blijft de kalender visueel bruikbaar. De app vult nadrukkelijk geen daadwerkelijke begintijden of eindtijden in Excel in. Je kunt de historische registratie aanklikken om de bestaande uren of later alsnog werkelijke tijden aan te passen. Is er op één dag meer dan zestien uur zonder tijd, dan blijven de resterende registraties toegankelijk onder 'Niet ingetekend'.

Nieuwe uren kun je ook zonder tijd invoeren: beide tijdvelden leeg laten en alleen het aantal uren registreren. Als je beide tijdvelden invult, volgt het aantal uren automatisch uit het tijdsverschil. Overlappende registratieblokken staan naast elkaar. Het invoervenster waarschuwt bij nieuwe, daadwerkelijk overlappende tijdvakken. Bestaande projecturen, gedeeltelijke declaraties, ritgegevens en het mutatielog blijven behouden.

De Excel-werkmap bewaart de optionele kolommen `Begintijd` en `Eindtijd`. Oudere jaarbestanden blijven zonder conversie leesbaar en de nieuwe velden gaan via de bestaande STACK-verbinding naar het privé-moederbestand. Er komen geen klantgegevens op GitHub.

## Direct gebruiken

**Cloudflare en STACK zijn verschillende diensten.** STACK bewaart het Excel-moederbestand. Cloudflare Workers is een apart beveiligd tussenstation, omdat GitHub Pages niet rechtstreeks met een geheim STACK-wachtwoord kan synchroniseren. De webapp vereist inloggen met de aparte toegangscode voordat de gegevens zichtbaar of bewerkbaar zijn.

1. Open `index.html` in een browser, of publiceer de bestanden uit de webmap op GitHub Pages.
2. Zorg dat het privébestand `LA-Uren-Km-2026.xlsx` op STACK staat (zie de eenmalige configuratie hieronder).
3. Log in met het Cloudflare Worker-adres en de afzonderlijke toegangscode. Voer nieuwe uren in via **Agenda** of **Registreren**.
4. Via **Instellingen → Bestand** kun je een Excel-export downloaden. Een import vervangt uitsluitend met bevestiging en versiecontrole het bestaande online jaarbestand.

Het projectnummer toont meteen de projectomschrijving. Er zijn tien instelbare activiteiten. Bestaande registraties en projecten worden in één venster aangepast; alleen nieuwe registraties doorlopen de vragen stapsgewijs. De bedrijfsnaam en het logo zijn instelbaar onder **Instellingen → Bedrijf** en worden in de Excel-werkmap opgeslagen (logo automatisch verkleind voor Excel). Datumregels tonen weekdag en jaar. De huidige maand toont zes regels, desgewenst alle regels. In **Projecten** staan totalen per maand en jaar. In **Declaraties** kunnen uren ook gedeeltelijk worden gedeclareerd.

## STACK-koppeling

De website (GitHub Pages) is openbaar; gegevens, WebDAV-adres en wachtwoorden staan alleen in het privé-Excel-moederbestand en in beveiligde Cloudflare Worker-instellingen. De browser krijgt nooit het STACK-token. De app vraagt bij het inloggen om een **aparte toegangscode** en bewaart die niet permanent in de browser.

### Eenmalig op STACK

1. Open de persoonlijke STACK-webinterface, maak de map **`LA-Uren`** aan in de hoofdmap (de Worker kan deze map ook bij de eerste opslag maken).
2. Upload het privébestand `LA-Uren-Km-2026.xlsx` naar die map. De echte projecten en uren horen dus **niet** op GitHub. Maak in dezelfde map later een apart `LA-Uren-Km-2027.xlsx` via de webapp.
3. Controleer onder de persoonlijke STACK-instellingen het **WebDAV-adres**. De officiële TransIP-indeling is `https://<account>.stack.storage/remote.php/webdav/`. Het browseradres `/webdav/files/<gebruiker>` is hiervoor niet geschikt. Een token is vereist wanneer voor STACK tweestapsverificatie actief is.

### Eenmalig op Cloudflare

1. Log in bij [Cloudflare Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages) en zorg dat je het Workers-project kunt publiceren.
2. Publiceer `server/worker.js` als Cloudflare Worker met de instellingen uit `server/wrangler.toml` (`APP_ORIGIN = https://lemso.nl,https://mlemson.github.io`). Dat kan vanaf een lokale clone van de repository met:

   ```bash
   cd server
   npx wrangler login
   npx wrangler deploy
   ```

3. Ga in Cloudflare naar de **Worker → Settings → Variables and Secrets** en voeg de volgende vier waarden toe als **Secret**, niet als zichtbare tekstvariabele:

   | Naam | Waarde |
   | --- | --- |
   | `STACK_FOLDER_URL` | Het echte WebDAV-mapadres, eindigend op `/remote.php/webdav/LA-Uren` |
   | `STACK_USER` | De STACK-gebruikersnaam |
   | `STACK_TOKEN` | Het STACK-WebDAV-token (of wachtwoord zonder 2FA) |
   | `APP_PASSWORD` | Een nieuw, uniek, lang wachtwoord voor toegang via de webapp |

   Optioneel: `ORS_API_KEY` als Secret voor rijroutes. Zet **nooit** een STACK-token in de repository, GitHub Pages, de URL of een screenshot.
4. Activeer de Worker-route/het `workers.dev`-adres. De Worker bevat `GET /api/status` (alleen na inloggen), `GET/PUT /api/year/2026`, `GET/PUT /api/year/2027`, enzovoort. De Worker maakt de doelmap desgewenst bij de eerste opslag aan.
5. Open de [website](https://mlemson.github.io/urenregistratie/), vul op het inlogscherm bij **Adres beveiligde koppeling** alleen het **`https://...workers.dev`**-adres in, en vul bij **Toegangscode** `APP_PASSWORD` in. Kies **Inloggen**.

De toegestane website-origins staan in `server/wrangler.toml` onder `APP_ORIGIN` als een kommagescheiden lijst. Voor deze website zijn dat `https://lemso.nl,https://mlemson.github.io,https://boekuur.nl`. Voeg bij een domeinwijziging alleen de exacte vertrouwde HTTPS-origin toe. Stel nooit `*` in. In Cloudflare moet dezelfde waarde bij **Runtime variables and secrets → Production** staan.

### Veilig bewaren

- STACK is altijd leidend bij elke login, ook na herladen van de browser. Er worden bij het inloggen geen lokale wijzigingen naar STACK gestuurd en een afwijkende lokale kopie blokkeert het inloggen niet.
- Onverwerkte lokale gegevens worden indien mogelijk als afzonderlijke herstelkopie in deze browser bewaard. Na inloggen is de laatste herstelkopie voor het geselecteerde jaar te downloaden via **Instellingen → Bestand → Lokale herstelkopie downloaden**. Deze wordt nooit automatisch samengevoegd of geüpload.
- Alleen ingelogde gebruikers kunnen gegevens bekijken en wijzigen. De toegangscode staat tijdelijk in het browsertabblad (sessionStorage), niet in GitHub of Excel. Het inlogscherm is een interfacebeveiliging; eerder lokaal bewaarde gegevens zijn niet versleuteld en kunnen via browseropslag toegankelijk zijn voor iemand met toegang tot het apparaat.
- Wijzigingen tijdens een ingelogde sessie worden automatisch op STACK opgeslagen. De tekst onder 'Ingelogd' meldt of de opslag klaar is. Bij een echte ETag-versieconflict wordt niets overschreven; opnieuw inloggen laadt de actuele STACK-versie. Download indien nodig eerst een Excel-kopie.
- Een nieuw jaar wordt vanuit het ingelogde huidige jaar rechtstreeks op STACK aangemaakt, met een voorwaarde dat het doelbestand nog niet bestaat.
- Download minimaal maandelijks een aparte back-up. Gebruik de app niet gelijktijdig op meerdere apparaten; de server is geen volwaardig samenwerkingsplatform met rijvergrendeling.
- Laat naast de aparte app-toegangscode bij voorkeur Cloudflare-rate-limiting of Cloudflare Access instellen.

### Testen

```bash
cd server
npm test
```

Deze tests gebruiken alleen fictieve WebDAV-gegevens en bereiken niet de echte STACK-opslag. Een live verbinding kan pas worden bevestigd als de Cloudflare Worker is gepubliceerd en voorzien van de vier geheime instellingen.

## Registratie en fiscus

- **2026:** het standaard rekenbedrag voor zakelijke kilometers met privévervoer is € 0,25 per kilometer. Dit is een inkomstenbelastingberekening, niet automatisch een aan klanten factureerbaar tarief. Voor 2027 is het tarief bewust niet ingevuld.
- Bij de registratie en in het bewerkvenster wordt de autoroute van vertrekpostcode naar bestemmingspostcode automatisch berekend; standaard is dit een retourrit (2 × enkele reis). Het is mogelijk een enkele reis te kiezen of het aantal kilometers handmatig te corrigeren. De postcodezoeker gebruikt PDOK en de router gebruikt bij ontbrekende ORS-sleutel een openbare OSRM-demodienst. Die demodienst heeft beperkingen en geen beschikbaarheidsgarantie; voor structureel zakelijk gebruik verdient een eigen router of OpenRouteService met toegangssleutel de voorkeur. Autoafstand wordt op basis van postcodelocaties en de autoroute berekend wanneer een routeplanner bereikbaar is. De uitkomst is indicatief; controleer of deze overeenkomt met de werkelijk gereden afstand. Voor volledige fiscale rittenregistratie (zoals bewijs van maximaal 500 privé-kilometers bij een zakelijke auto) zijn begin-/eindkilometerstand, werkelijke adressen, beide ritten van een retour en uitzonderlijke routes belangrijk. Gebruik daarvoor de uitbreidbare ritgegevens en laat de registratie op jouw autosituatie aansluiten.
- Ook indirecte ondernemersuren worden meegenomen in het jaaroverzicht.
- De declaratiepagina maakt **voorstellen/registraties**, geen juridisch volledige btw-facturen. Bewaar de werkelijk verzonden facturen daarnaast, inclusief de verplichte afnemer- en btw-gegevens.
- De app houdt een mutatielog bij en ondersteunt een downloadbare Excel-back-up. Voor de fiscale bewaarplicht is betrouwbaar bewaren en terug kunnen vinden noodzakelijk. Bewaar de definitieve jaarexporten en originele facturen doorgaans 7 jaar; bij specifieke gegevens over onroerende zaken kan 10 jaar gelden.

## Overname 2026

De overgenomen gegevens staan alleen in het afzonderlijk aangeleverde privébestand. De publieke GitHub-repository bevat geen projecten, uurregels, oude declaraties of andere klantgegevens.

De oude factuurbedragen en referenties staan in `HistorischeDeclaraties`. De oorspronkelijke werkmap koppelde deze bedragen niet eenduidig aan individuele geregistreerde uren. Om dubbel declareren te voorkomen zijn de historische registraties op **onbekend** gezet. Beoordeel ze per project onder **Declaraties** en geef aan of niets, alles of een deel al is gedeclareerd. Nieuwe registraties zijn direct openstaand.

## Technische bestanden

- `index.html`, `style.css`, `app.js`: browserprogramma.
- `seed.js`: lege startconfiguratie. Geen persoonsgegevens.
- `server/worker.js`: beveiligde WebDAV-adapter en routeberekening.
- `server/worker.test.mjs`: tests voor beveiliging, opslagversies en postcoderoutes.
- Excel-moederbestanden: afzonderlijk downloaden en **privé** bewaren.

SheetJS 0.20.3 wordt vanaf de officiële SheetJS-CDN geladen. Om volledig onafhankelijk van internet-CDN's te werken kan de scriptbibliotheek later lokaal worden opgeslagen en via een relatief pad worden geladen.

## Betrouwbaarheid

Bij ontbreken van STACK blijven gegevens lokaal in de browser. Dit is **geen vervanging voor een back-up**. De site is niet bedoeld voor gelijktijdig bewerken op meerdere apparaten zonder gecontroleerde STACK-synchronisatie. Bewaar tokens uitsluitend in de Cloudflare Worker-secrets, niet in HTML, JavaScript of GitHub.

## GitHub Pages

Publiceer via **Settings → Pages → Build and deployment → Deploy from a branch**, kies `main` en `/(root)` en sla op. Het adres wordt dan `https://mlemson.github.io/urenregistratie/`. De site is publiek, maar het werkbestand staat niet in de repository. De Cloudflare Worker moet apart worden gepubliceerd en met privéinstellingen worden verbonden voordat STACK-synchronisatie kan werken.
## Declaraties: controle en correcties

De dropdown toont alle projecten in het geselecteerde jaar, ook afgesloten projecten en projecten waarvan alle uren zijn gedeclareerd. `Uren nog te declareren` toont uitsluitend registraties met `FacturatieStatus=open` en positieve beschikbare uren. Het uitklapbare overzicht **Alle registraties van dit project** toont de volledige stand: geregistreerd, historisch als gedeclareerd beoordeeld, toegewezen aan concept/verzonden declaraties, nog open, en registraties met onbekende of andere status. Oude bedragen uit de projectlijst zijn niet betrouwbaar te koppelen aan individuele uren en worden afzonderlijk getoond. Een lege of onbekende status wordt nooit automatisch als vrijgegeven beschouwd.

Declaraties behouden hun regels ook na intrekken of terugdraaien. Een concept intrekken zet de status op `vervallen`; na een expliciet gemotiveerde correctie van een verzonden declaratie wordt de status `teruggedraaid`. Beide komen dan niet meer in de actieve urenreservering voor; de historische record en audit blijven. Het herstellen van zo'n declaratie kan alleen als de oorspronkelijke uren nog beschikbaar zijn, zodat geen dubbel declaratiebeslag ontstaat. Correctie in deze app past **geen externe factuur of boekhouding** aan. Bij statusbeoordeling wordt altijd gecontroleerd dat historische + actieve gedeclareerde uren niet boven het geregistreerde aantal uitkomen. Alle correcties blijven in het tabblad `Mutaties` van het Excel-moederbestand.

### Eigen domein boekuur.nl

`boekuur.nl` staat als `CNAME` van de GitHub Pages-site geconfigureerd. De browser mag alleen via `https://boekuur.nl` op de beveiligde STACK-koppeling inloggen; een adres op `http://boekuur.nl` wordt expliciet geweigerd, omdat HTTP geen veilige omgeving is voor een toegangscode. Controleer in GitHub → Settings → Pages of het certificaat actief is en zet **Enforce HTTPS** aan. Zorg dat DNS bij deze Pages-site hoort en eventuele proxy/doorverwijzing geen terugschakeling naar HTTP veroorzaakt. Controleer bij Cloudflare Worker → Settings → Variables and Secrets → Production dat `APP_ORIGIN` de exacte waarde `https://boekuur.nl` bevat; voeg `http://boekuur.nl` niet toe. Na een verandering van `server/wrangler.toml` moet de Worker daadwerkelijk opnieuw gepubliceerd worden om gewijzigde configuratie over te nemen.

## Gebruik door andere zelfstandigen en bedrijven

- De oorspronkelijke site op `https://boekuur.nl/` en `https://mlemson.github.io/urenregistratie/` bevat een **bestaande STACK-administratie** en de daarbij horende toegangscode. Deel deze code niet met nieuwe gebruikers of andere bedrijven.
- De separate [bedrijfsomgeving](https://boekuur.nl/bedrijfsomgeving/) heeft bedrijfscodes, persoonlijke accounts, gescheiden bedrijven en uitnodigingen. De backend draait **voorlopig op een D1-testdatabase**. Een publiek aanmeldscherm met e-mailverificatie is voorbereid en staat op de website, maar is op de testdatabase bewust uitgeschakeld. Voor nieuwe bedrijven zijn een aparte D1-productiedatabase, geverifieerde verzendmail, herstel/back-ups en beveiligde productieconfiguratie vereist; gebruikers hebben daarna geen installatiecode nodig. Gebruik de pilot daarom niet voor echte klantgegevens.
- De publieke pagina [Starten met Boekuur](https://boekuur.nl/starten.html) geeft gebruikers de juiste route. De [korte handleiding](https://boekuur.nl/handleiding.html) legt de bediening uit zonder inlog- of klantgegevens te publiceren.

## Registraties verwijderen en kopiëren

Ga naar **Registreren → Wijzig → Verwijderen** om een foutieve of testregistratie te verwijderen. Alleen registraties zonder historisch gedeclareerde uren én zonder koppeling met een declaratie kunnen worden verwijderd. Na bevestiging verdwijnen hun uren en kilometers uit de totalen. Een volledige kopie van de verwijderde registratie blijft in het Excel-tabblad `Mutaties` bewaard. Ook regels die naar vervallen declaraties verwijzen blijven beschermd.

Activeer **Instellingen → Extra functies → Registratie kopiëren** en kies **Opties bewaren**. Daarna staat de knop **Kopieer** naast registraties op de pagina Registreren en **Kopieer als nieuw** in het bewerkvenster. Project, activiteit, omschrijving en uren worden overgenomen; datum is vandaag als het geselecteerde jaar het huidige jaar is. Tijden, postcodes en kilometers worden **niet** gekopieerd. Pas na **Bewaren** wordt het een extra registratie.

## Zelfregistratie met e-mailbevestiging – uitrol

De frontend op `/bedrijfsomgeving/` toont nu een eigen aanmeldformulier via `?start=bedrijf` en de verificatiepagina `/bedrijfsomgeving/verifieren.html`. De serverimplementatie, migraties en de uitgebreide API-/isolatietests staan op branch [ontwikkeling/multi-bedrijf](https://github.com/mlemson/urenregistratie/tree/ontwikkeling/multi-bedrijf/team). Totdat het productieplatform is geconfigureerd, is `PUBLIC_SIGNUP_ENABLED=false` op de test-Worker. Activering op de testdatabase is uitdrukkelijk niet bedoeld.

Na controle van de mailprovider is het vervolg: afzonderlijke lege D1-productiedatabase `boekuur-production` aanmaken; het bijgeleverde `team/server/wrangler.production.example.toml` met die ID gebruiken; D1-migraties 0001–0003 op die database toepassen; verzenddomein `boekuur.nl` verifiëren bij Resend; `RESEND_API_KEY` uitsluitend als versleutelde Cloudflare-secret toevoegen; `MAIL_FROM`, `VERIFY_URL` en `APP_ORIGIN` juist instellen; frontend en verificatiepagina naar de nieuwe API laten wijzen; een complete end-to-end test met fictieve accounts uitvoeren; pas daarna de publieke featureflag aanzetten. Zie [team/README.md](https://github.com/mlemson/urenregistratie/blob/ontwikkeling/multi-bedrijf/team/README.md) voor de volledige instructies. Wachtwoordherstel en operationele back-up-/privacyprocedures zijn nog niet productierijp.


## Openbare interactieve demo

Open `/demo/` op Boekuur.nl of gebruik de knop **Bekijk demo** op de bestaande startpagina. Zie [demo/README.md](demo/README.md) voor het demoscript, de isolatie en de testinstructies. De demo gebruikt dezelfde bedrijfsfrontend, maar uitsluitend een lokale, tijdelijke API in het geheugen. Geen D1, STACK, account, maildienst of Cloudflare-configuratie vereist. De bestaande administratie blijft intact. De demo is geen productieomgeving of bewijs van de werking van de echte server.
