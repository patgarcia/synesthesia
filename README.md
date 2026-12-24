# synesthesia

An art gallery with a vision to emulate a voluntary synesthetic experience.

The motivation behind this installation, is to provide a vantage point into the life of people with the type of synesthesia, who experience color as sounds.

It is also a take on how [Neil Harbisson](https://www.ted.com/talks/neil_harbisson_i_listen_to_color?language=en_), a color-blind artist, experiences color as sound.

![App Demo](React%20App.gif)

## Repo
The repository can be found at https://github.com/patgarcia/synesthesia

## API
The Metropolitan Art Museum API https://metmuseum.github.io/
## How a color sounds
* Hue picks the note, lightness picks the octave, and intensity sets how loud and bright it is. Grays barely whisper
* "In tune" keeps to a pentatonic scale. "Every hue" gives each shade its own pitch
* "Play it" sweeps across the painting and picks out what stands out. "Unmix it" sorts the painting by note
* Bring your own picture, or use your camera. Neither ever leaves the page

## Technologies used
* React and Vite
* WebGL 2 (the painting is about 21,000 tiles) and Web Audio, with no libraries for either

## Run it
```
npm install
npm start
npm run build
```
The site is the `build` folder. It can be served from anywhere, with no rewrite rules.

## Images and CORS
The Met's newer image host allows pages to read its pixels, so images load directly. If one fails, the app tries the proxy in `REACT_APP_PROXY`, when that's set in `.env`.

## Live site
https://synesthesia.patricio.work/
