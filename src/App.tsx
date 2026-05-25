import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";

// Firebase
import { initializeApp } from "firebase/app";
import {
  getFirestore,
  collection,
  addDoc,
  onSnapshot,
  updateDoc,
  deleteDoc,
  doc,
  query,
  where,
} from "firebase/firestore";

// CONFIG
const firebaseConfig = {
  apiKey: "TU_API_KEY",
  authDomain: "TU_AUTH_DOMAIN",
  projectId: "TU_PROJECT_ID",
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// IA
const OPENAI_API_KEY = "TU_API_KEY_OPENAI";

async function generarResumenIA(texto: string): Promise<string> {
  if (!OPENAI_API_KEY) return "⚠️ Configura tu API KEY";

  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: "Consultor estratégico CT+i" },
          { role: "user", content: texto },
        ],
      }),
    });

    const data = await res.json();
    return data?.choices?.[0]?.message?.content || "Sin respuesta IA";
  } catch {
    return "❌ Error IA";
  }
}

// TIPOS
type Note = {
  id: string;
  text: string;
  x: number;
  y: number;
  color: string;
  user: string;
  tema: string;
};

type Tema = {
  id: string;
  nombre: string;
  color: string;
};

const palette = ["#008542", "#0097A7", "#F9A825", "#8E24AA"];

// POST-IT
const Sticky: React.FC<{ note: Note }> = ({ note }) => {
  const [pos, setPos] = useState({ x: note.x, y: note.y });
  const [text, setText] = useState(note.text);
  const [editing, setEditing] = useState(false);

  const move = async (_: any, info: any) => {
    const newPos = { x: pos.x + info.offset.x, y: pos.y + info.offset.y };
    setPos(newPos);
    await updateDoc(doc(db, "notes", note.id), newPos);
  };

  const save = async () => {
    setEditing(false);
    await updateDoc(doc(db, "notes", note.id), { text });
  };

  const eliminar = async () => {
    await deleteDoc(doc(db, "notes", note.id));
  };

  return (
    <motion.div
      drag
      onDragEnd={move}
      style={{ position: "absolute", top: pos.y, left: pos.x }}
    >
      <div
        style={{
          background: note.color,
          padding: 10,
          borderRadius: 10,
          width: 220,
        }}
      >
        {editing ? (
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onBlur={save}
            autoFocus
          />
        ) : (
          <div onDoubleClick={() => setEditing(true)}>{text}</div>
        )}
        <div style={{ fontSize: 10 }}>👤 {note.user}</div>
        <button onClick={eliminar}>❌</button>
      </div>
    </motion.div>
  );
};

// INSTRUCCIONES
const HelpOverlay = ({ onClose }: any) => (
  <div
    style={{
      position: "fixed",
      inset: 0,
      background: "rgba(0,0,0,0.7)",
      display: "flex",
      justifyContent: "center",
      alignItems: "center",
      zIndex: 9999,
    }}
  >
    <div style={{ background: "white", padding: 20, borderRadius: 10 }}>
      <h2>🚀 Cómo usar</h2>
      <ul>
        <li>Doble click → crear idea</li>
        <li>Arrastrar → mover</li>
        <li>Editar → doble click</li>
        <li>Crear/eliminar temáticas</li>
        <li>IA → resumen</li>
        <li>Exportar → CSV</li>
      </ul>
      <button onClick={onClose}>Continuar</button>
    </div>
  </div>
);

// USUARIO
const UserModal = ({ onSave }: any) => {
  const [name, setName] = useState("");

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.6)",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        zIndex: 9999,
      }}
    >
      <div style={{ background: "white", padding: 20, borderRadius: 10 }}>
        <h3>👤 Escribe tu nombre</h3>
        <input value={name} onChange={(e) => setName(e.target.value)} />
        <button onClick={() => onSave(name)}>Entrar</button>
      </div>
    </div>
  );
};

// APP
export default function App() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [temas, setTemas] = useState<Tema[]>([]);
  const [temaActivo, setTemaActivo] = useState("");
  const [nuevoTema, setNuevoTema] = useState("");
  const [user, setUser] = useState("");
  const [showHelp, setShowHelp] = useState(true);
  const [showUser, setShowUser] = useState(false);
  const [resumen, setResumen] = useState("");

  const closeHelp = () => {
    setShowHelp(false);
    setShowUser(true);
  };

  const guardarUsuario = (name: string) => {
    if (!name) return;
    localStorage.setItem("user", name);
    setUser(name);
    setShowUser(false);
  };

  useEffect(() => {
    const unsub = onSnapshot(collection(db, "temas"), (snap) => {
      const data = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Tema) }));
      setTemas(data);
      if (data.length && !temaActivo) setTemaActivo(data[0].nombre);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!temaActivo) return;
    const q = query(collection(db, "notes"), where("tema", "==", temaActivo));
    const unsub = onSnapshot(q, (snap) => {
      setNotes(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Note) })));
    });
    return () => unsub();
  }, [temaActivo]);

  const crearTema = async () => {
    if (!nuevoTema) return;
    await addDoc(collection(db, "temas"), {
      nombre: nuevoTema,
      color: palette[Math.floor(Math.random() * palette.length)],
    });
    setNuevoTema("");
  };

  const eliminarTema = async (id: string) => {
    await deleteDoc(doc(db, "temas", id));
  };

  const crearNota = async (e: any) => {
    if (!user || !temaActivo) return;

    const rect = e.currentTarget.getBoundingClientRect();

    await addDoc(collection(db, "notes"), {
      text: "Nueva idea",
      user,
      tema: temaActivo,
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      color: "#FFF475",
    });
  };

  const generarResumen = async () => {
    const texto = notes.map((n) => n.text).join("\\n");
    setResumen("Generando...");
    setResumen(await generarResumenIA(texto));
  };

  const exportarCSV = () => {
    const csv = [
      ["Texto", "Usuario", "Tema"],
      ...notes.map((n) => [n.text, n.user, n.tema]),
    ]
      .map((r) => r.join(","))
      .join("\\n");

    const blob = new Blob([csv]);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "mural.csv";
    a.click();
  };

  return (
    <div style={{ display: "flex", height: "100vh" }}>
      {showHelp && <HelpOverlay onClose={closeHelp} />}
      {showUser && <UserModal onSave={guardarUsuario} />}

      <div
        style={{
          width: 300,
          background: "#008542",
          color: "white",
          padding: 15,
        }}
      >
        <img
          src="https://upload.wikimedia.org/wikipedia/commons/3/37/Iguana_iguana_Portoviejo_01.jpg"
          style={{ width: "100%", borderRadius: 8 }}
        />

        <h3>Ecopetrol</h3>

        <h4>Temáticas</h4>
        {temas.map((t) => (
          <div key={t.id} style={{ display: "flex" }}>
            <div style={{ flex: 1 }} onClick={() => setTemaActivo(t.nombre)}>
              {t.nombre}
            </div>
            <button onClick={() => eliminarTema(t.id)}>❌</button>
          </div>
        ))}

        <input
          value={nuevoTema}
          onChange={(e) => setNuevoTema(e.target.value)}
          placeholder="Nueva temática"
        />
        <button onClick={crearTema}>Agregar</button>

        <hr />

        <button onClick={generarResumen}>🧠 IA</button>
        <div style={{ fontSize: 11 }}>{resumen}</div>

        <hr />

        <button onClick={exportarCSV}>📥 Exportar</button>

        <div>👤 {user}</div>
      </div>

      <div onDoubleClick={crearNota} style={{ flex: 1, position: "relative" }}>
        {notes.map((n) => (
          <Sticky key={n.id} note={n} />
        ))}
      </div>
    </div>
  );
}
