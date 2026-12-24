import { useEffect, useRef, useState } from "react";
import { getArt, getDepartments, search, showable } from "./met";
import { noteOf } from "./sound";

const PAGE = 24;

export default function Gallery({ dept, sound, wake, tune, close }) {
  const box = useRef(null), end = useRef(null);
  const [depts, setDepts] = useState([]);
  const [words, setWords] = useState(""), [q, setQ] = useState("");
  const [art, setArt] = useState([]), [total, setTotal] = useState(null), [at, setAt] = useState(0);
  const [loading, setLoading] = useState(false), [trouble, setTrouble] = useState("");

  useEffect(() => { box.current.showModal(); getDepartments().then(setDepts).catch(() => setTrouble("The Met isn't answering right now.")); }, []);
  useEffect(() => { const t = setTimeout(() => setQ(words.trim()), 350); return () => clearTimeout(t); }, [words]);

  const id = depts.find((d) => d.slug === dept)?.departmentId;
  const ready = !dept || !!id;
  useEffect(() => { setArt([]); setAt(0); setTotal(null); }, [dept, q]);

  useEffect(() => {
    if (!ready) return;
    const stop = new AbortController(); let live = true;
    setLoading(true); setTrouble("");
    (async () => {
      try {
        const r = await search({ q, dept: id ?? (q ? undefined : 11), highlights: !q, offset: at, limit: PAGE }, stop.signal);
        const found = (await Promise.all(r.ids.map((n) => getArt(n).catch(() => null)))).filter((o) => o?.primaryImageSmall);
        if (!live) return;
        setTotal(r.total); setArt((a) => (at ? [...a, ...found.filter((f) => !a.some((o) => o.objectID === f.objectID))] : found));
      } catch (e) { if (live && e.name !== "AbortError") setTrouble("The Met isn't answering right now. Try again in a moment."); }
      finally { if (live) setLoading(false); }
    })();
    return () => { live = false; stop.abort(); };
  }, [q, id, ready, at]);

  const more = total !== null && at + PAGE < total;
  useEffect(() => {
    if (!more || loading) return;
    const o = new IntersectionObserver(([e]) => e.isIntersecting && setAt((n) => n + PAGE), { root: box.current, rootMargin: "600px" });
    o.observe(end.current); return () => o.disconnect();
  }, [more, loading, at]);

  return (
    <dialog className="gallery" ref={box} onCancel={(e) => { e.preventDefault(); close(); }} aria-label="Gallery">
      <div className="bar">
        <h2>Gallery</h2>
        <input type="search" placeholder="An artist, a place, a thing" aria-label="Search the Met" value={words} onChange={(e) => setWords(e.target.value)} />
        <select aria-label="Department" value={dept} onChange={(e) => { location.hash = `#/d/${e.target.value}`; }}>
          <option value="">{q ? "Every department" : "Highlights"}</option>
          {depts.map((d) => <option key={d.departmentId} value={d.slug}>{d.displayName}</option>)}
        </select>
        <button type="button" onClick={close}>Close</button>
      </div>
      <ul className="wall">{art.map((o) => <Picture key={o.objectID} o={o} sound={sound} wake={wake} tune={tune} />)}</ul>
      <p className="end" ref={end}>{trouble || (loading ? "Bringing up pictures…" : !art.length && total !== null ? "Nothing with a picture matches that. Try another word." : more ? "" : art.length ? "That's all of them." : "")}</p>
    </dialog>
  );
}

function Picture({ o, sound, wake, tune }) {
  const [notes, setNotes] = useState([]), img = useRef(null), timers = useRef([]);

  // Five strips across the picture, each one's strongest color
  const read = () => {
    try {
      const c = document.createElement("canvas"); c.width = 25; c.height = 16;
      const p = c.getContext("2d", { willReadFrequently: true }); p.drawImage(img.current, 0, 0, 25, 16);
      const d = p.getImageData(0, 0, 25, 16).data;
      setNotes([0, 1, 2, 3, 4].map((s) => { let top = [0, 0, 0], best = -1; for (let y = 0; y < 16; y++) for (let x = s * 5; x < s * 5 + 5; x++) { const i = (y * 25 + x) * 4, rgb = [d[i], d[i + 1], d[i + 2]], v = Math.max(...rgb) - Math.min(...rgb); if (v > best) { best = v; top = rgb; } } return top; }));
    } catch { /* no notes for this one */ }
  };
  const hum = () => { hush(); timers.current = notes.map((rgb, i) => setTimeout(() => sound.play(noteOf(...rgb, tune), i / 2 - 1, 0.7), i * 110)); };
  const hush = () => timers.current.forEach(clearTimeout);
  useEffect(() => hush, []);

  return (
    <li>
      <a href={`#/s/${o.objectID}`} onClick={wake} onPointerEnter={(e) => e.pointerType === "mouse" && hum()} onPointerLeave={hush} onFocus={hum} onBlur={hush}>
        <img ref={img} crossOrigin="anonymous" src={showable(o.primaryImageSmall)} alt="" loading="lazy" onLoad={read} />
        <span className="strip" aria-hidden="true">{notes.map((c, i) => <i key={i} style={{ background: `rgb(${c})` }} />)}</span>
        <b>{o.title}</b>
        <span>{[o.artistDisplayName || o.culture, o.objectDate].filter(Boolean).join(", ")}</span>
      </a>
    </li>
  );
}
