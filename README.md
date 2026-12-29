# Baas van de Berg

Bordspel voor een groep op wintersport. Iedereen speelt op zijn eigen telefoon, via een link. Geen app en geen account nodig.

**Spelen:** https://puria1998.github.io/baas-van-de-berg/

- Zo werkt het: gooi en loop over de berg. Is een plek vrij, dan is hij van je team. Is hij van een ander, dan betaal je huur. Hebben alle teams gegooid, dan volgt een minispel: iedereen raadt, stemt of gooit sneeuwballen, of één team doet een opdracht. Het team met het meeste geld wint.
- 2 tot 8 teams, van 7 vrienden tot een hele zaal. Je ziet er eerst vier; de rest staat achter *Meer teams*. Kies je hetzelfde team, dan spelen jullie samen.
- Groot scherm: open de link op een tv of laptop, kies *Groot scherm* en vul de kamercode in.
- Duur: 10, 15, 20, 30 of 45 minuten; standaard 15.
- Wie de kamer maakt, is de spelleider en start het spel. Is die twee minuten weg uit de lobby, dan krijgt iemand anders de startknop.
- De spelleider kiest de regels: *Simpel* (standaard) of *Uitgebreid*, met kopen, bouwen, overnemen, een veiling, een pot en de EHBO-post.
- Samen in een team: elke beurt gooit iemand anders. Bij de sneeuwballen tellen de meeste stemmen. In de uitgebreide regels stemt het team over kopen, overnemen en bouwen op de eigen plek, hooguit tien tellen; bij gelijke stand beslist wie gegooid heeft. Op de veiling telt het middelste bod.

## Bestanden

- `inhoud.js` alle teksten: velden, kaarten, opdrachten, vragen
- `regels.js` spelregels, zonder scherm of netwerk
- `net.js` verbinding: twee openbare MQTT-servers, één toestel is de bank, een ander neemt het over als dat wegvalt. Elk toestel luistert naar zijn eigen berichten, zodat een telefoon met slechte wifi het spel niet kan overnemen
- `bord.js`, `spel.js`, `stijl.css` het bord en de schermen

Namen en keuzes gaan via openbare berichtenservers en verlopen binnen een dag. Er staat verder niets op een server.

## Van anderen

[MQTT.js](https://github.com/mqttjs/MQTT.js) (MIT), [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT), lettertypen Barlow en Barlow Condensed (SIL Open Font License).
De spelregels zijn geïnspireerd op klassieke vastgoedspellen. Naam, bord, tekeningen en teksten zijn eigen werk; er is geen band met Monopoly of Hasbro.
