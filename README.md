# NEXUS-9: Ultima Citadelă

Tower defense futurist și distopic, jucabil în browser: https://devwebro.github.io/tower-defence/

Anul 2189. Rețeaua orașului s-a trezit și s-a numit Roiul. Apără ultimele nuclee energetice ale oamenilor.

- 4 hărți (una sau două breșe), 25 de valuri fiecare, bossi la valurile 10, 20 și 25
- 7 turele cu câte 4 niveluri: Laser Puls, Railgun, Arc Tesla, Criogen, Mortier Plasmă, Lansator Roi, Releu Overclock
- 11 tipuri de inamici: armură, scuturi, unități aeriene, reparatori, teleportare, inamici care se divid
- Abilități: lovitură orbitală și impuls EMP; dificultate Coșmar și mod infinit
- Grafică, muzică și efecte sonore generate integral din cod (Canvas 2D + WebAudio)

## Dezvoltare

```
npm install
npm run dev     # http://localhost:5190
npm run check   # tipuri + teste (un bot joacă toate hărțile) + build
```

Publicarea pe GitHub Pages se face automat la fiecare push pe `main`.
