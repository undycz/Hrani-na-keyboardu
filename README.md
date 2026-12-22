# Hrajeme na keyboard 🎹

Lokální webová aplikace pro výuku hry na keyboard. Funguje bez internetu.

## Spuštění
1. Stáhni celou složku `keyboard-app` (soubory musí být spolu). Online verze s mikrofonem: https://undycz.github.io/Hrani-na-keyboardu/
2. Otevři `index.html` v Chrome nebo Edge (dvojklik).
3. Ťukni na písničku s liškou → **🎤 Zapnout mikrofon** → povol mikrofon → **▶ Hrát**.

Tip: keyboard postav blízko počítače a ztlum ostatní zvuky. Když mikrofon reaguje moc / málo,
otevři ⚙ a posuň **Citlivost mikrofonu** (zelený proužek má při hraní přeskočit žlutou čárku).

## Co aplikace umí
- Klaviatura C4–C6, barevné klávesy, české názvy (C D E F G A H; černé Cis, Dis, Fis, Gis, B).
- Rozpoznávání tónu z mikrofonu (autokorelační metoda YIN), okénko „Slyším" ukazuje zahraný tón.
- Padající noty; **Čekej na správný tón** (v ⚙, zapnuto) = písnička počká, dokud dítě netrefí klávesu.
  Po vypnutí běží písnička v tempu a hodnotí se trefa do rytmu.
- Klávesa, kterou má zahrát = pulzuje ve své barvě + 👇. Právě znějící klávesa = světle modrá.
- **Režim 🎵 Hraje v rytmu** (tlačítko vedle ▶ Hrát): písnička nečeká, hraje metronom a hlídá, jestli
  klávesa zazněla včas a je držená celou dobu noty – nota „zajíždí“ do klávesy, zelená = držíš správně,
  oranžová = pustila jsi moc brzo. Za správné držení jsou body navíc.
- Za správný tón hvězdičky a body, série (×3 🔥) přidává bonus, na konci 1–3 hvězdy a rekord.
- **👂 Poslechnout** přehraje melodii, **Volné hraní** = jen klaviatura a hvězdičky.
- „Nezáleží na oktávě" (zapnuto) – počítá se tón bez ohledu na to, ve které oktávě se hraje.
- Bez mikrofonu se dá hrát myší/prstem na obrazovce nebo klávesnicí počítače
  (A S D F G H J K L = C D E F G A H C D, mezerník = hrát/pauza).

- **🎯 Nastavit mikrofon** (v ⚙, poprvé se spustí samo): chvilku ticha, pak jedna klávesa – citlivost se nastaví sama.
- **Prstoklad**: na padajících notách a na klávese je číslo prstu (1 = palec … 5 = malíček), na začátku nápověda, kam položit palec.
  Dopočítává se automaticky, nebo ho zapiš k notě jako `"prst": 3`.
- **Učení po kouscích**: písnička se sama rozdělí podle řádků textu; po dohrání kousku jde tlačítkem na další, nakonec celá.
- **🐢 Procvičování těžkých míst** (v ⚙, zapnuto): když se v pár notách za sebou nahromadí tři chyby, písnička se zastaví,
  místo se zahraje pomalu, pak o něco rychleji, a pokračuje se od jeho začátku. Chyby z procvičeného místa se odpouštějí.
- **🗺️ Cesta s liškou** (úvodní obrazovka): písničky jsou za sebou od nejlehčí, dohraná odemkne další. Pod **📋 Všechny písničky** jsou přístupné všechny.
- **🎹 Vyzkoušej klávesy** (v menu): projde klávesy jednu po druhé, ukáže, jaký tón mikrofon slyšel a za jak dlouho ho poznal,
  a poradí (třeba když je na keyboardu zapnuté Transpose). Výsledek jde zkopírovat.
- **Nálepky a série**: za každou dohranou celou písničku nálepka do alba (📒 v menu), za 3 hvězdy zlatá navíc. V menu se ukazuje, kolik dní v řadě se hraje.
- **Hlasová pochvala**: v ⚙ „🎙 Nahrát pochvalu“ (až 5 nahrávek, přehrávají se náhodně každých 8 správných tónů a na konci).
  Bez nahrávky použije český hlas prohlížeče, pokud ho zařízení má.

- **Vzhled:** liška, která skáče radostí, povzbuzuje a na konci tancuje; témata pozadí (Noc, Vesmír, Moře,
  Louka, Zima) v menu; lesklé noty, záře klávesy při trefě, konfety na konci.
- **👶 Jednoduchý pohled** (v menu nebo v ⚙): schová tlačítka pro rodiče a zvětší písmena.
- **Hry na sluch** (v menu):
  - 🎧 **Poznej tón** – aplikace zahraje tón, dítě najde klávesu. Začíná se třemi klávesami (C D E), po 3 správných se přidá další.
  - 🦜 **Zopakuj po mně** – aplikace zahraje krátkou melodii (od 2 tónů), dítě ji zopakuje. Po 3 úspěších o tón delší.

## Písničky
- 🐣 **Úplný začátek:** Jedna klávesa C, Ťuk ťuk C a D, Tři kamarádi C D E, Skáče žabka C E G, Schůdky,
  Stupnice pěti prstů C–G, Stupnice C dur (s prstokladem).
- **Lehké:** Prší prší, Skákal pes, Pec nám spadla, Když jsem husy pásala.
- **Střední:** Kočka leze dírou, Ovčáci čtveráci, Já do lesa nepojedu, Holka modrooká, Travička zelená,
  Běžela ovečka, koleda Nesem vám noviny 🎄.
- **Těžší:** Rolničky, Kdyby byl Bavorov, Óda na radost.

Lidové písně a koledy, Beethoven a Jingle Bells jsou volná díla; cvičení jsou vlastní.

## Licence
Kód je pod licencí MIT (viz soubor LICENSE).

## Celá obrazovka a instalace na tablet
Prohlížeč nedovolí webu zapnout celou obrazovku sám, aplikace ji proto zapne při prvním dotyku
(nebo tlačítkem ⛶). Nejlepší je přidat si ji na plochu – pak se spouští rovnou přes celou obrazovku
a funguje i bez internetu:
- **Android (Chrome):** otevři odkaz → menu ⋮ → **Přidat na plochu / Instalovat aplikaci**.
- **iPad (Safari):** otevři odkaz → tlačítko Sdílet → **Přidat na plochu**.

## Přidání písničky
Písničky jsou v `pisnicky.js` – obsah za `window.PISNICKY =` je čistý JSON, popis polí je
v komentáři na začátku souboru. Stačí zkopírovat jeden blok a upravit ho.

Druhá možnost: v menu **📂 Přidat písničky (.json)** a vybrat soubor s jednou písničkou
nebo seznamem písniček ve stejném formátu (uloží se v prohlížeči).
