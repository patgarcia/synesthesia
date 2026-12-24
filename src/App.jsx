import { useCallback, useEffect, useRef, useState } from "react";
import { Sound, TUNES, VOICES, noteOf } from "./sound";
import { Painting, spectrum } from "./painting";
import { OPENING, borders, crop, getArt, loadImage, surprise } from "./met";
import Gallery from "./Gallery";

const calm = matchMedia("(prefers-reduced-motion: reduce)");
const WORD = [..."Synesthesia"];
const COLOR = { objectID: "color", title: "Every color there is", objectDate: "", artistDisplayName: "", mine: true };
const css = ([r, g, b]) => `rgb(${r} ${g} ${b})`;

export default function App() {
  const canvas = useRef(null), room = useRef(null), chip = useRef(null), letters = useRef([]);
  const art = useRef(null), sound = useRef(null);
  const [piece, setPiece] = useState(OPENING);
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [unmixed, setUnmixed] = useState(false);
  const [voice, setVoice] = useState(0), [tune, setTune] = useState(0);
  const [browsing, setBrowsing] = useState(null); // null, or a department slug, or ""
  const [about, setAbout] = useState(false);
  const [busy, setBusy] = useState(true);
  const [trouble, setTrouble] = useState("");
  const [bare, setBare] = useState(false);
  const live = useRef({}); live.current = { tune, piece };
  const camera = useRef(null), turn = useRef(0), file = useRef(null);

  // ---- hearing ----
  const heat = useRef(WORD.map(() => 0)), tint = useRef(WORD.map(() => ""));
  const sing = useCallback((spot, gain = 1, strength = 0.9) => {
    const n = noteOf(...spot.rgb, live.current.tune);
    sound.current.play(n, (spot.u - 0.5) * 1.6, gain);
    art.current.ring(spot, (0.35 + n.loud * 0.65) * strength);
    const i = Math.min(WORD.length - 1, Math.floor(n.step * WORD.length));
    if (!n.gray) { heat.current[i] = 1; tint.current[i] = css(spot.rgb.map((c) => Math.min(255, c + 60))); }
    return n;
  }, []);

  const wake = useCallback(async () => {
    try { sound.current.start(); } catch { setTrouble("This browser won't play sound."); }
    setStarted(true);
  }, []);

  // ---- showing ----
  const stopCamera = () => { camera.current?.srcObject?.getTracks().forEach((t) => t.stop()); camera.current = null; };
  const hang = useCallback(async (get, info) => {
    const mine = ++turn.current;
    setBusy(true); setTrouble("");
    try {
      const obj = typeof info === "function" ? await info() : info;
      const img = await get(obj);
      if (mine !== turn.current) return;
      chip.current.hidden = true;
      stopCamera(); setPiece(obj); setUnmixed(false); setAbout(false);
      const edge = obj.primaryImageSmall ? borders(img) : null;
      await art.current.show(edge ? await crop(img, edge) : img);
      if (mine !== turn.current) return;
      setBusy(false);
      // The first copy is small and quick. Trade up once it is on the wall.
      if (obj.primaryImage && innerWidth > 700 && !navigator.connection?.saveData) {
        setTimeout(async () => {
          try {
            if (mine !== turn.current) return;
            const bmp = await crop(await loadImage(obj.primaryImage), edge, 2200);
            if (mine === turn.current) art.current.sharpen(bmp);
          } catch { /* the small one is fine */ }
        }, 2600);
      }
    } catch (e) { if (mine === turn.current) { setBusy(false); setTrouble(e.message || "That picture didn't load."); } }
  }, []);
  const hangArt = useCallback((info) => hang((o) => { if (!o.primaryImageSmall) throw new Error("The Met can't share a picture of that one."); return loadImage(o.primaryImageSmall); }, info), [hang]);

  const follow = useCallback(() => {
    const [, kind, id] = location.hash.split("/");
    if (kind === "d") return setBrowsing(id || "");
    setBrowsing(null);
    if (kind === "s" && id === "color") return hang(async () => spectrum(), COLOR);
    if ((kind === "s" || kind === "art-object") && id) {
      if (String(live.current.piece?.objectID) !== id || !art.current.source) hangArt(() => getArt(id)).then(() => kind === "art-object" && setAbout(true));
      return;
    }
    if (!art.current.source) hangArt(OPENING);
  }, [hang, hangArt]);

  useEffect(() => {
    sound.current ??= new Sound();
    try { art.current ??= new Painting(canvas.current, calm.matches); } catch { setTrouble("Synesthesia needs WebGL 2, which is off in this browser. Turning on hardware acceleration usually fixes it."); setBusy(false); return; }
    follow();
    addEventListener("hashchange", follow);
    return () => removeEventListener("hashchange", follow);
  }, [follow]);

  // The picture fills whatever room the layout leaves it
  useEffect(() => {
    const measure = () => { const r = room.current.getBoundingClientRect(); if (art.current) art.current.room = { x: r.x, y: r.y, w: r.width, h: r.height }; };
    measure();
    const o = new ResizeObserver(measure); o.observe(room.current); o.observe(document.body);
    return () => o.disconnect();
  }, [started, bare, about]);

  useEffect(() => { if (sound.current) sound.current.voice = voice; }, [voice]);
  useEffect(() => { if (art.current) art.current.mixTo = unmixed ? 1 : 0; }, [unmixed]);

  // Each letter of the name stands for a slice of the color wheel, and stretches when its note sounds
  useEffect(() => {
    let raf, was = 0;
    const go = (now) => {
      raf = requestAnimationFrame(go);
      const dt = Math.min(0.1, (now - was) / 1000); was = now;
      letters.current.forEach((el, i) => {
        if (!el) return;
        const h = (heat.current[i] *= Math.exp(-dt * 2.2)), breath = calm.matches ? 0 : Math.sin(now / 1400 + i * 0.7) * 9;
        const wide = Math.round(92 + breath + (calm.matches ? 0 : h * 50));
        if (el.w !== wide) { el.w = wide; el.style.fontStretch = `${wide}%`; }
        const c = h > 0.04 ? `color-mix(in oklab, ${tint.current[i]} ${Math.round(Math.min(1, h * 1.6) * 100)}%, var(--ink))` : "";
        if (el.c !== c) { el.c = c; el.style.color = c; }
      });
      if (art.current) document.documentElement.style.setProperty("--wall", css(art.current.wall.map((v) => Math.round(v * 255))));
    };
    raf = requestAnimationFrame(go);
    return () => cancelAnimationFrame(raf);
  }, []);

  // ---- touching ----
  const fingers = useRef(new Map());
  const move = (e, force) => {
    const a = art.current; if (!a) return;
    if (e.pointerType === "mouse") a.leanTo = [((e.clientX / innerWidth) - 0.5) * 0.09, (0.5 - e.clientY / innerHeight) * 0.09];
    else if (!force && !fingers.current.has(e.pointerId)) return;
    const spot = a.hit(e.clientX, e.clientY), c = chip.current;
    c.hidden = !spot;
    if (!spot) { fingers.current.delete(e.pointerId); return; }
    const n = noteOf(...spot.rgb, live.current.tune), last = fingers.current.get(e.pointerId), now = performance.now();
    c.style.transform = `translate(${Math.min(e.clientX + 18, innerWidth - 96)}px, ${Math.max(8, e.clientY - 54)}px)`;
    c.style.setProperty("--now", css(spot.rgb)); c.lastChild.textContent = n.name;
    const far = last ? Math.hypot(spot.x - last.x, spot.y - last.y) : 9;
    if (!force && last && (now - last.t < 65 || (n.key === last.key ? far < 0.09 : far < 0.012))) return;
    fingers.current.set(e.pointerId, { x: spot.x, y: spot.y, t: now, key: n.key });
    sing(spot, e.pointerType === "mouse" && !e.buttons ? 0.8 : 1);
  };
  const lift = (e) => { fingers.current.delete(e.pointerId); if (e.pointerType !== "mouse") chip.current.hidden = true; };

  // ---- playing itself: a line crosses the picture and picks out what stands out ----
  useEffect(() => {
    if (!playing) return;
    const STEPS = 48, a = art.current; let i = 0, id, stop = false, raf;
    const beat = 60000 / 104 / 2, t0 = performance.now();
    const line = () => { if (stop) return; a.sweep = ((((performance.now() - t0) / beat / STEPS) % 1) - 0.5) * a.aspect; raf = requestAnimationFrame(line); };
    if (!calm.matches) line();
    const best = (u0, u1, v0, v1) => {
      let top = null, score = -1;
      for (let k = 0; k < 14; k++) {
        const s = a.at(u0 + Math.random() * (u1 - u0), v0 + Math.random() * (v1 - v0)), n = noteOf(...s.rgb, live.current.tune);
        const v = n.loud + Math.random() * 0.45; if (v > score) { score = v; top = s; }
      }
      return top;
    };
    const go = () => {
      if (stop) return;
      if (a.in > 0.9 && a.colors && !document.hidden) {
        const col = i % STEPS, u0 = col / STEPS, u1 = (col + 1) / STEPS;
        if (i % 8 === 0) sing(best(u0, u1, 0.7, 0.995), 1, 1);
        if (i % 4 === 2 || i % 8 === 4) sing(best(u0, u1, 0.35, 0.7), 0.7, 0.75);
        if (i % 2 === 0 || Math.random() < 0.45) sing(best(u0, u1, 0.005, 0.4), 0.55, 0.6);
      }
      i++; id = setTimeout(go, Math.max(0, t0 + i * beat - performance.now()));
    };
    go();
    return () => { stop = true; clearTimeout(id); cancelAnimationFrame(raf); a.sweep = -9; };
  }, [playing, sing]);

  const togglePlay = async () => { await wake(); setPlaying((p) => !p); };
  const another = async () => { await wake(); hangArt(async () => { const o = await surprise(live.current.piece?.objectID); history.replaceState(null, "", `#/s/${o.objectID}`); return o; }); };

  const own = (f) => {
    if (!f?.type?.startsWith("image/")) return setTrouble("That isn't a picture this browser can open.");
    const url = URL.createObjectURL(f);
    history.replaceState(null, "", "#/"); wake();
    hang(() => loadImage(url), { objectID: "mine", title: f.name.replace(/\.\w+$/, ""), mine: true, artistDisplayName: "Your picture" }).finally(() => URL.revokeObjectURL(url));
  };
  const look = async () => {
    await wake();
    hang(async () => {
      let stream;
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 } }, audio: false }); }
      catch { throw new Error("The camera is off or not allowed. You can change that in your browser's site settings."); }
      const v = document.createElement("video"); v.muted = v.playsInline = true; v.srcObject = stream; await v.play();
      setTimeout(() => { camera.current = v; }, 0);
      history.replaceState(null, "", "#/");
      return v;
    }, { objectID: "camera", title: "The room you're in", mine: true, camera: true, artistDisplayName: "Seen by your camera, and never sent anywhere" });
  };

  useEffect(() => {
    const key = (e) => {
      if (e.target.matches("input, select, textarea") || browsing !== null || e.metaKey || e.ctrlKey) return;
      if (e.key === " " && !e.target.matches("button, a")) { e.preventDefault(); togglePlay(); }
      else if (e.key === "u") setUnmixed((u) => !u);
      else if (e.key === "n") another();
      else if (e.key === "h") setBare((b) => !b);
      else if (e.key === "Escape") { setAbout(false); setBare(false); }
    };
    addEventListener("keydown", key); return () => removeEventListener("keydown", key);
  });

  const who = [piece.artistDisplayName, piece.objectDate].filter(Boolean).join(", ");
  return (
    <div className={`hall${started ? " open" : ""}${bare ? " bare" : ""}${about ? " reading" : ""}`}
      onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (e.dataTransfer.files[0]) own(e.dataTransfer.files[0]); }}>
      <canvas ref={canvas} aria-label={`${piece.title}. Move over it to hear its colors.`}
        onPointerDown={(e) => { if (!started) wake(); fingers.current.set(e.pointerId, { x: 9, y: 9, t: 0 }); move(e, true); }} onPointerMove={(e) => move(e)} onPointerUp={lift} onPointerCancel={lift}
        onPointerLeave={(e) => { chip.current.hidden = true; fingers.current.delete(e.pointerId); }} />
      <div className="room" ref={room} />
      <div className="chip" ref={chip} hidden aria-hidden="true"><i /><b> </b></div>

      <header>
        <h1 aria-label="Synesthesia">{WORD.map((l, i) => <span key={i} aria-hidden="true" ref={(el) => (letters.current[i] = el)}>{l}</span>)}</h1>
        {!started && <>
          <p className="lead">Hear what a painting sounds like. Move over it, and every color plays its own note.</p>
          <div className="row">
            <button type="button" className="solid" onClick={togglePlay}>Play this painting</button>
            <button type="button" onClick={wake}>Let me play it</button>
          </div>
        </>}
      </header>

      <a className="home" href="https://patricio.work/">Patricio Garcia</a>

      <footer>
        <button type="button" className="label" aria-expanded={about} onClick={() => setAbout(!about)}>
          <b>{piece.title}</b>{who && <span>{who}</span>}
        </button>
        {started && (
          <div className="row">
            <button type="button" className="solid" aria-pressed={playing} onClick={togglePlay}>{playing ? "Stop" : "Play it"}</button>
            <button type="button" aria-pressed={unmixed} disabled={!!piece.camera} title="Sort the painting by note, low to high" onClick={() => setUnmixed(!unmixed)}>{unmixed ? "Put it back" : "Unmix it"}</button>
            <button type="button" onClick={another} disabled={busy}>Another painting</button>
            <button type="button" onClick={() => { location.hash = "#/d/"; }}>Gallery</button>
            <button type="button" onClick={() => file.current.click()}>Your picture</button>
            <button type="button" onClick={look}>Camera</button>
            <select aria-label="Instrument" value={voice} onChange={(e) => setVoice(+e.target.value)}>{VOICES.map((v, i) => <option key={v} value={i}>{v}</option>)}</select>
            <select aria-label="Tuning" title="In tune keeps to a scale. Every hue gives each shade its own pitch, the way Neil Harbisson hears them." value={tune} onChange={(e) => setTune(+e.target.value)}>{TUNES.map((v, i) => <option key={v} value={i}>{v}</option>)}</select>
          </div>
        )}
      </footer>
      <input type="file" accept="image/*" hidden ref={file} onChange={(e) => { if (e.target.files[0]) own(e.target.files[0]); e.target.value = ""; }} />
      <p className="note" role="status">{trouble || (busy ? "Hanging the picture…" : "")}</p>

      {about && (
        <aside aria-label="About this picture">
          <h2>{piece.title}</h2>
          {piece.mine ? <p>{piece.camera ? "Point the camera around and move over the picture. The video stays in this page." : piece.objectID === "color" ? "The whole wheel from left to right, light at the top and dark at the bottom." : "It stays in this page. Nothing is uploaded."}</p> : (
            <dl>
              {[["Artist", piece.artistDisplayName], ["About", piece.artistDisplayBio], ["Date", piece.objectDate], ["Culture", piece.culture], ["Medium", piece.medium], ["Size", piece.dimensions], ["Kind", piece.classification], ["Department", piece.department]].filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            </dl>
          )}
          <h3>How it sounds</h3>
          <p>Hue picks the note, lightness picks the octave, and intensity makes it louder and brighter. Grays barely whisper. It's a take on how Neil Harbisson, an artist who sees no color, <a href="https://www.ted.com/talks/neil_harbisson_i_listen_to_color">listens to it instead</a>.</p>
          <div className="row">
            {piece.objectURL && <a className="button" href={piece.objectURL}>See it at the Met</a>}
            {piece.objectID !== "color" && <a className="button" href="#/s/color">Hear every color</a>}
            <button type="button" onClick={() => setAbout(false)}>Close</button>
          </div>
        </aside>
      )}

      {browsing !== null && <Gallery dept={browsing} sound={sound.current} wake={wake} tune={tune}
        close={() => { const id = piece.objectID; history.replaceState(null, "", typeof id === "number" ? `#/s/${id}` : "#/"); setBrowsing(null); }} />}
    </div>
  );
}
