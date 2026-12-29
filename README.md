# Baas van de Berg

Bordspel voor een groep op wintersport. Iedereen speelt op zijn eigen telefoon, via een link. Geen app en geen account nodig.

**Spelen:** https://puria1998.github.io/baas-van-de-berg/

- 2 tot 8 teams, van 7 vrienden tot een hele zaal. Kies je hetzelfde team, dan spelen jullie samen.
- Groot scherm: open de link op een tv of laptop, kies *Groot scherm* en vul de kamercode in.
- Duur: 10, 15, 20, 30 of 45 minuten.
- Samen in een team: elke beurt gooit iemand anders. Over kopen, overnemen en bouwen op je eigen plek stemt het team, hooguit tien tellen. Bij gelijke stand beslist wie gegooid heeft. Bij de sneeuwballen tellen de meeste stemmen, op de veiling het middelste bod.

## Bestanden

- `inhoud.js` alle teksten: velden, kaarten, opdrachten, vragen
- `regels.js` spelregels, zonder scherm of netwerk
- `net.js` verbinding: twee openbare MQTT-servers, één toestel is de bank, een ander neemt het over als dat wegvalt. Elk toestel luistert naar zijn eigen berichten, zodat een telefoon met slechte wifi het spel niet kan overnemen
- `bord.js`, `spel.js`, `stijl.css` het bord en de schermen

Namen en keuzes gaan via openbare berichtenservers en verlopen binnen een dag. Er staat verder niets op een server.

## Van anderen

[MQTT.js](https://github.com/mqttjs/MQTT.js) (MIT), [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT), lettertypen Barlow en Barlow Condensed (SIL Open Font License).
De spelregels zijn geïnspireerd op klassieke vastgoedspellen. Naam, bord, tekeningen en teksten zijn eigen werk; er is geen band met Monopoly of Hasbro.
