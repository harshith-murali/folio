/**
 * Folio shape library: standard UML notation (LLD) and architecture icons (HLD), drawn from
 * native canvas primitives so every symbol stays a crisp, editable vector — recolor, resize,
 * relabel, or ungroup it like any other shape.
 *
 * Each factory returns Excalidraw element skeletons in local coordinates (origin top-left).
 * `insertShape` in the editor converts them, offsets them to the drop point and groups them.
 */

export type Skeleton = Record<string, unknown>;

export type LibraryCategory = "uml" | "relations" | "hld" | "devices";

export type LibraryShape = {
  id: string;
  name: string;
  category: LibraryCategory;
  keywords?: string;
  build: () => Skeleton[];
};

// ───────────────────────────── primitives ─────────────────────────────

const INK = "#1e1e1e";
const SANS = 6; // Nunito (bundled)
const MONO = 3; // Cascadia (bundled)

const base = { strokeColor: INK, roughness: 0, strokeWidth: 1.5, fillStyle: "solid" as const };

function rect(x: number, y: number, width: number, height: number, o: Skeleton = {}): Skeleton {
  return { type: "rectangle", x, y, width, height, backgroundColor: "transparent", ...base, ...o };
}
function ellipse(x: number, y: number, width: number, height: number, o: Skeleton = {}): Skeleton {
  return { type: "ellipse", x, y, width, height, backgroundColor: "transparent", ...base, ...o };
}
function diamond(x: number, y: number, width: number, height: number, o: Skeleton = {}): Skeleton {
  return { type: "diamond", x, y, width, height, backgroundColor: "transparent", ...base, ...o };
}
/** Polyline from absolute points; `closed` repeats the first point. */
function poly(pts: [number, number][], o: Skeleton & { closed?: boolean } = {}): Skeleton {
  const { closed, ...rest } = o;
  const all = closed ? [...pts, pts[0]] : pts;
  const [x0, y0] = all[0];
  return {
    type: "line",
    x: x0,
    y: y0,
    points: all.map(([x, y]) => [x - x0, y - y0]),
    backgroundColor: "transparent",
    ...base,
    roundness: null,
    ...rest,
  };
}
function text(x: number, y: number, value: string, o: Skeleton = {}): Skeleton {
  return { type: "text", x, y, text: value, fontSize: 16, fontFamily: SANS, strokeColor: INK, ...o };
}
/** Text horizontally centred on cx (fixed up after conversion, once its width is known). */
function ctext(cx: number, y: number, value: string, o: Skeleton = {}): Skeleton {
  return text(cx, y, value, { textAlign: "center", ...o, customData: { folioCenterX: cx } });
}
function arrow(x: number, y: number, pts: [number, number][], o: Skeleton = {}): Skeleton {
  return { type: "arrow", x, y, points: pts, ...base, startArrowhead: null, endArrowhead: null, ...o };
}
function arc(cx: number, cy: number, rx: number, ry: number, from: number, to: number, steps = 16): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = from + ((to - from) * i) / steps;
    out.push([cx + rx * Math.cos(t), cy + ry * Math.sin(t)]);
  }
  return out;
}
const label = (cx: number, y: number, value: string) => ctext(cx, y, value, { fontSize: 15 });

// ───────────────────────────── UML (LLD) ─────────────────────────────

function classBox(stereotype: string | null, name: string, attrs: string, methods: string | null, fill = "#fff9db"): Skeleton[] {
  const w = 220;
  const headH = stereotype ? 50 : 34;
  const attrsLines = attrs.split("\n").length;
  const attrsH = 14 + attrsLines * 20;
  const methodLines = methods ? methods.split("\n").length : 0;
  const methodsH = methods ? 14 + methodLines * 20 : 0;
  const h = headH + attrsH + methodsH;
  const els: Skeleton[] = [rect(0, 0, w, h, { backgroundColor: fill })];
  if (stereotype) els.push(ctext(w / 2, 6, stereotype, { fontSize: 13 }));
  els.push(ctext(w / 2, stereotype ? 24 : 8, name, { fontSize: 17 }));
  els.push(poly([[0, headH], [w, headH]]));
  els.push(text(10, headH + 7, attrs, { fontFamily: MONO, fontSize: 14, lineHeight: 1.43 }));
  if (methods) {
    els.push(poly([[0, headH + attrsH], [w, headH + attrsH]]));
    els.push(text(10, headH + attrsH + 7, methods, { fontFamily: MONO, fontSize: 14, lineHeight: 1.43 }));
  }
  return els;
}

function stickActor(nameText = "Actor"): Skeleton[] {
  return [
    ellipse(20, 0, 30, 30),
    poly([[35, 30], [35, 75]]),
    poly([[10, 45], [60, 45]]),
    poly([[35, 75], [15, 110]]),
    poly([[35, 75], [55, 110]]),
    label(35, 116, nameText),
  ];
}

const UML: LibraryShape[] = [
  {
    id: "uml-class",
    name: "Class",
    category: "uml",
    keywords: "class lld oop",
    build: () => classBox(null, "ClassName", "- id: UUID\n- name: String", "+ save(): void\n+ findById(id): Self"),
  },
  {
    id: "uml-interface",
    name: "Interface",
    category: "uml",
    keywords: "interface contract",
    build: () => classBox("«interface»", "Repository", "", "+ find(id): T\n+ save(entity: T): void", "#e7f5ff").filter((e) => !(e.type === "text" && e.text === "")),
  },
  {
    id: "uml-abstract",
    name: "Abstract class",
    category: "uml",
    keywords: "abstract base",
    build: () => classBox("«abstract»", "Shape", "# color: Color", "+ area(): double {abstract}\n+ draw(): void", "#f3f0ff"),
  },
  {
    id: "uml-enum",
    name: "Enumeration",
    category: "uml",
    keywords: "enum",
    build: () => classBox("«enumeration»", "OrderStatus", "PENDING\nPAID\nSHIPPED\nCANCELLED", null, "#ebfbee"),
  },
  {
    id: "uml-object",
    name: "Object",
    category: "uml",
    keywords: "instance object diagram",
    build: () => [
      rect(0, 0, 200, 90, { backgroundColor: "#fff9db" }),
      ctext(100, 8, "order1 : Order", { fontSize: 16 }),
      poly([[42, 30], [158, 30]], { strokeWidth: 1 }),
      poly([[0, 38], [200, 38]]),
      text(10, 46, "id = 42\nstatus = PAID", { fontFamily: MONO, fontSize: 14 }),
    ],
  },
  { id: "uml-actor", name: "Actor", category: "uml", keywords: "use case user stick", build: () => stickActor("Customer") },
  {
    id: "uml-usecase",
    name: "Use case",
    category: "uml",
    keywords: "use case oval",
    build: () => [ellipse(0, 0, 180, 70, { backgroundColor: "#fff9db", label: { text: "Place order", fontSize: 16, fontFamily: SANS } })],
  },
  {
    id: "uml-system",
    name: "System boundary",
    category: "uml",
    keywords: "use case system boundary subject",
    build: () => [rect(0, 0, 360, 260, { backgroundColor: "transparent" }), text(12, 8, "System", { fontSize: 16 })],
  },
  {
    id: "uml-package",
    name: "Package",
    category: "uml",
    keywords: "package namespace module",
    build: () => [
      rect(0, 0, 80, 22, { backgroundColor: "#f1f3f5" }),
      rect(0, 22, 220, 120, { backgroundColor: "#f1f3f5" }),
      text(8, 2, "billing", { fontSize: 13 }),
    ],
  },
  {
    id: "uml-component",
    name: "Component",
    category: "uml",
    keywords: "component module deployment",
    build: () => [
      rect(0, 0, 210, 90, { backgroundColor: "#e7f5ff" }),
      ctext(105, 18, "«component»", { fontSize: 13 }),
      ctext(105, 40, "PaymentService", { fontSize: 17 }),
      rect(172, 8, 26, 30, { backgroundColor: "#ffffff", strokeWidth: 1 }),
      rect(166, 13, 12, 6, { backgroundColor: "#ffffff", strokeWidth: 1 }),
      rect(166, 25, 12, 6, { backgroundColor: "#ffffff", strokeWidth: 1 }),
    ],
  },
  {
    id: "uml-node",
    name: "Node (deployment)",
    category: "uml",
    keywords: "node deployment device execution environment 3d box",
    build: () => [
      poly([[0, 20], [20, 0], [220, 0], [200, 20]], { closed: true, backgroundColor: "#dee2e6" }),
      poly([[200, 20], [220, 0], [220, 110], [200, 130]], { closed: true, backgroundColor: "#ced4da" }),
      rect(0, 20, 200, 110, { backgroundColor: "#f1f3f5" }),
      ctext(100, 38, "«device»", { fontSize: 13 }),
      ctext(100, 60, "App Server", { fontSize: 17 }),
    ],
  },
  {
    id: "uml-note",
    name: "Note",
    category: "uml",
    keywords: "note comment",
    build: () => [
      poly([[0, 0], [170, 0], [190, 20], [190, 100], [0, 100]], { closed: true, backgroundColor: "#fff3bf" }),
      poly([[170, 0], [170, 20], [190, 20]], { strokeWidth: 1 }),
      text(12, 14, "Invariants and\nconstraints go here", { fontSize: 15 }),
    ],
  },
  {
    id: "uml-lifeline",
    name: "Lifeline",
    category: "uml",
    keywords: "sequence lifeline participant",
    build: () => [
      rect(0, 0, 140, 44, { backgroundColor: "#e7f5ff", label: { text: ":Service", fontSize: 16, fontFamily: SANS } }),
      poly([[70, 44], [70, 300]], { strokeStyle: "dashed" }),
    ],
  },
  {
    id: "uml-activation",
    name: "Activation bar",
    category: "uml",
    keywords: "sequence execution activation",
    build: () => [rect(0, 0, 16, 120, { backgroundColor: "#ffffff" })],
  },
  {
    id: "uml-message",
    name: "Sync message",
    category: "uml",
    keywords: "sequence call message",
    build: () => [arrow(0, 20, [[0, 0], [220, 0]], { endArrowhead: "triangle" }), ctext(110, 0, "request()", { fontSize: 14 })],
  },
  {
    id: "uml-return",
    name: "Return message",
    category: "uml",
    keywords: "sequence reply return",
    build: () => [arrow(220, 20, [[0, 0], [-220, 0]], { endArrowhead: "arrow", strokeStyle: "dashed" }), ctext(110, 0, "response", { fontSize: 14 })],
  },
  {
    id: "uml-state",
    name: "State",
    category: "uml",
    keywords: "state machine",
    build: () => [rect(0, 0, 160, 60, { backgroundColor: "#ebfbee", roundness: { type: 3 }, label: { text: "Processing", fontSize: 16, fontFamily: SANS } })],
  },
  { id: "uml-initial", name: "Initial node", category: "uml", keywords: "start initial state activity", build: () => [ellipse(0, 0, 28, 28, { backgroundColor: INK })] },
  {
    id: "uml-final",
    name: "Final node",
    category: "uml",
    keywords: "end final state activity",
    build: () => [ellipse(0, 0, 34, 34, { backgroundColor: "#ffffff", strokeWidth: 2 }), ellipse(7, 7, 20, 20, { backgroundColor: INK })],
  },
  {
    id: "uml-action",
    name: "Action",
    category: "uml",
    keywords: "activity action step",
    build: () => [rect(0, 0, 170, 56, { backgroundColor: "#fff9db", roundness: { type: 3 }, label: { text: "Validate cart", fontSize: 16, fontFamily: SANS } })],
  },
  {
    id: "uml-decision",
    name: "Decision / merge",
    category: "uml",
    keywords: "activity decision branch merge",
    build: () => [diamond(0, 0, 60, 60, { backgroundColor: "#ffffff" })],
  },
  {
    id: "uml-fork",
    name: "Fork / join",
    category: "uml",
    keywords: "activity fork join parallel",
    build: () => [rect(0, 0, 200, 8, { backgroundColor: INK })],
  },
  {
    id: "er-entity",
    name: "ER entity",
    category: "uml",
    keywords: "database table entity er schema",
    build: () => classBox(null, "users", "PK id         uuid\n   email      text\n   created_at timestamptz", null, "#e7f5ff"),
  },
];

// ───────────────────────────── relationships ─────────────────────────────

function relation(name: string, o: Skeleton, ends?: [string, string]): Skeleton[] {
  const els: Skeleton[] = [arrow(0, 24, [[0, 0], [240, 0]], { strokeWidth: 2, ...o })];
  els.push(ctext(120, 0, name, { fontSize: 13, strokeColor: "#868e96" }));
  if (ends) {
    els.push(text(6, 30, ends[0], { fontSize: 13 }));
    els.push(text(222, 30, ends[1], { fontSize: 13 }));
  }
  return els;
}

const RELATIONS: LibraryShape[] = [
  { id: "rel-association", name: "Association", category: "relations", build: () => relation("association", {}, ["1", "*"]) },
  { id: "rel-directed", name: "Directed association", category: "relations", build: () => relation("navigable", { endArrowhead: "arrow" }) },
  { id: "rel-inheritance", name: "Inheritance (generalization)", category: "relations", keywords: "extends is-a", build: () => relation("extends", { endArrowhead: "triangle_outline" }) },
  { id: "rel-realization", name: "Realization (implements)", category: "relations", keywords: "implements interface", build: () => relation("implements", { endArrowhead: "triangle_outline", strokeStyle: "dashed" }) },
  { id: "rel-dependency", name: "Dependency", category: "relations", keywords: "uses depends", build: () => relation("«use»", { endArrowhead: "arrow", strokeStyle: "dashed" }) },
  { id: "rel-aggregation", name: "Aggregation", category: "relations", keywords: "has-a shared", build: () => relation("has", { startArrowhead: "diamond_outline" }, ["1", "0..*"]) },
  { id: "rel-composition", name: "Composition", category: "relations", keywords: "owns part-of", build: () => relation("owns", { startArrowhead: "diamond" }, ["1", "1..*"]) },
  { id: "rel-one-many", name: "ER one-to-many", category: "relations", keywords: "crow foot er", build: () => relation("1 : N", { startArrowhead: "crowfoot_one", endArrowhead: "crowfoot_many" }) },
  { id: "rel-many-many", name: "ER many-to-many", category: "relations", keywords: "crow foot er", build: () => relation("N : M", { startArrowhead: "crowfoot_many", endArrowhead: "crowfoot_many" }) },
  { id: "rel-dataflow", name: "Data flow", category: "relations", keywords: "request flow hld", build: () => relation("HTTPS", { endArrowhead: "triangle", strokeColor: "#1971c2", strokeWidth: 2 }) },
  { id: "rel-async", name: "Async / event", category: "relations", keywords: "event publish subscribe", build: () => relation("event", { endArrowhead: "triangle", strokeStyle: "dashed", strokeColor: "#e8590c", strokeWidth: 2 }) },
];

// ───────────────────────────── HLD icons ─────────────────────────────

function cylinder(w: number, h: number, fill: string, name: string, bands = 0): Skeleton[] {
  const ry = w * 0.16;
  const els: Skeleton[] = [
    ellipse(0, h - 2 * ry, w, 2 * ry, { backgroundColor: fill }),
    rect(0, ry, w, h - 2 * ry, { backgroundColor: fill, strokeColor: "transparent", roundness: null }),
    poly([[0, ry], [0, h - ry]]),
    poly([[w, ry], [w, h - ry]]),
  ];
  for (let i = 1; i <= bands; i++) {
    const y = ry + ((h - 2 * ry) * i) / (bands + 1);
    els.push(poly(arc(w / 2, y, w / 2, ry, 0, Math.PI, 18), { strokeWidth: 1 }));
  }
  els.push(ellipse(0, 0, w, 2 * ry, { backgroundColor: fill }));
  els.push(label(w / 2, h + 8, name));
  return els;
}

function serverUnit(y: number, w: number, fill: string): Skeleton[] {
  return [
    rect(0, y, w, 30, { backgroundColor: fill, roundness: { type: 3 } }),
    ellipse(10, y + 11, 8, 8, { backgroundColor: "#2f9e44", strokeColor: "#2f9e44" }),
    ellipse(22, y + 11, 8, 8, { backgroundColor: "#fab005", strokeColor: "#fab005" }),
    poly([[w - 40, y + 10], [w - 12, y + 10]], { strokeWidth: 1 }),
    poly([[w - 40, y + 20], [w - 12, y + 20]], { strokeWidth: 1 }),
  ];
}

function hexagon(cx: number, cy: number, r: number, o: Skeleton = {}): Skeleton {
  const pts: [number, number][] = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return poly(pts, { closed: true, ...o });
}

function globe(size: number, fill: string, name: string): Skeleton[] {
  const r = size / 2;
  return [
    ellipse(0, 0, size, size, { backgroundColor: fill }),
    ellipse(r * 0.45, 0, r * 1.1, size, { strokeWidth: 1 }),
    poly([[r, 0], [r, size]], { strokeWidth: 1 }),
    poly([[0, r], [size, r]], { strokeWidth: 1 }),
    poly(arc(r, r * 0.42, r * 0.85, r * 0.16, Math.PI, 2 * Math.PI, 18).reverse().map(([x, y]) => [x, y + r * 0.0]) as [number, number][], { strokeWidth: 1 }),
    poly(arc(r, r * 1.58, r * 0.85, r * 0.16, 0, Math.PI, 18) as [number, number][], { strokeWidth: 1 }),
    label(r, size + 8, name),
  ];
}

function cloudPath(w: number, h: number): [number, number][] {
  // Outline built from arcs: base line plus five bumps.
  const pts: [number, number][] = [];
  const add = (cx: number, cy: number, r: number, a0: number, a1: number) => pts.push(...arc(cx, cy, r, r, a0, a1, 10));
  const b = h * 0.78;
  add(w * 0.18, b - h * 0.16, h * 0.2, Math.PI * 0.5, Math.PI * 1.45);
  add(w * 0.36, h * 0.38, h * 0.3, Math.PI * 1.05, Math.PI * 1.85);
  add(w * 0.62, h * 0.32, h * 0.34, Math.PI * 1.15, Math.PI * 1.95);
  add(w * 0.84, b - h * 0.2, h * 0.24, Math.PI * 1.45, Math.PI * 2.5);
  pts.push([w * 0.18, b + h * 0.04]);
  return pts;
}

const HLD: LibraryShape[] = [
  { id: "hld-db", name: "Database", category: "hld", keywords: "sql postgres mysql rdbms", build: () => cylinder(90, 110, "#a5d8ff", "Database", 2) },
  { id: "hld-nosql", name: "NoSQL store", category: "hld", keywords: "mongo dynamo document key value", build: () => [...cylinder(90, 110, "#b2f2bb", "NoSQL", 0), ctext(45, 48, "{ }", { fontSize: 20, fontFamily: MONO })] },
  { id: "hld-cache", name: "Cache", category: "hld", keywords: "redis memcached in-memory", build: () => [...cylinder(90, 90, "#ffc9c9", "Cache", 0), ctext(45, 38, "⚡", { fontSize: 22 })] },
  {
    id: "hld-queue",
    name: "Message queue",
    category: "hld",
    keywords: "kafka rabbitmq sqs broker stream pubsub",
    build: () => [
      rect(0, 0, 180, 50, { backgroundColor: "#ffec99", roundness: { type: 3 } }),
      ...[1, 2, 3, 4].map((i) => poly([[i * 36, 8], [i * 36, 42]], { strokeWidth: 1 })),
      arrow(-34, 25, [[0, 0], [30, 0]], { endArrowhead: "triangle", strokeWidth: 1.5 }),
      arrow(184, 25, [[0, 0], [30, 0]], { endArrowhead: "triangle", strokeWidth: 1.5 }),
      label(90, 58, "Message queue"),
    ],
  },
  {
    id: "hld-server",
    name: "Server",
    category: "hld",
    keywords: "server vm host compute instance",
    build: () => [...serverUnit(0, 110, "#e9ecef"), ...serverUnit(36, 110, "#e9ecef"), ...serverUnit(72, 110, "#e9ecef"), label(55, 110, "Server")],
  },
  {
    id: "hld-service",
    name: "Microservice",
    category: "hld",
    keywords: "service container pod docker kubernetes",
    build: () => [hexagon(50, 45, 50, { backgroundColor: "#d0bfff" }), ctext(50, 34, "svc", { fontSize: 18, fontFamily: MONO }), label(50, 100, "Service")],
  },
  {
    id: "hld-function",
    name: "Serverless function",
    category: "hld",
    keywords: "lambda function faas",
    build: () => [rect(0, 0, 90, 90, { backgroundColor: "#ffd8a8", roundness: { type: 3 } }), ctext(45, 22, "λ", { fontSize: 40 }), label(45, 98, "Function")],
  },
  {
    id: "hld-lb",
    name: "Load balancer",
    category: "hld",
    keywords: "lb nginx haproxy elb traffic",
    build: () => [
      ellipse(0, 0, 100, 100, { backgroundColor: "#b2f2bb" }),
      arrow(14, 50, [[0, 0], [30, 0]], { strokeWidth: 2 }),
      arrow(44, 50, [[0, 0], [40, -28]], { endArrowhead: "triangle", strokeWidth: 2 }),
      arrow(44, 50, [[0, 0], [42, 0]], { endArrowhead: "triangle", strokeWidth: 2 }),
      arrow(44, 50, [[0, 0], [40, 28]], { endArrowhead: "triangle", strokeWidth: 2 }),
      label(50, 108, "Load balancer"),
    ],
  },
  {
    id: "hld-gateway",
    name: "API gateway",
    category: "hld",
    keywords: "api gateway ingress reverse proxy",
    build: () => [
      poly([[0, 0], [120, 0], [140, 40], [120, 80], [0, 80], [20, 40]], { closed: true, backgroundColor: "#d0bfff" }),
      ctext(70, 28, "API", { fontSize: 20, fontFamily: MONO }),
      label(70, 88, "API gateway"),
    ],
  },
  { id: "hld-cdn", name: "CDN / edge", category: "hld", keywords: "cdn edge cloudfront cache static", build: () => globe(96, "#99e9f2", "CDN") },
  { id: "hld-internet", name: "Internet", category: "hld", keywords: "internet web www public", build: () => globe(96, "#e7f5ff", "Internet") },
  {
    id: "hld-cloud",
    name: "Cloud",
    category: "hld",
    keywords: "cloud aws gcp azure provider",
    build: () => [poly(cloudPath(200, 120), { closed: true, backgroundColor: "#e7f5ff" }), ctext(100, 62, "Cloud", { fontSize: 18 })],
  },
  {
    id: "hld-storage",
    name: "Object storage",
    category: "hld",
    keywords: "s3 blob bucket gcs files",
    build: () => [
      poly([[0, 14], [16, 100], [84, 100], [100, 14]], { closed: true, backgroundColor: "#ffd8a8" }),
      ellipse(0, 0, 100, 28, { backgroundColor: "#ffe8cc" }),
      label(50, 108, "Object storage"),
    ],
  },
  {
    id: "hld-firewall",
    name: "Firewall",
    category: "hld",
    keywords: "firewall waf security",
    build: () => {
      const els: Skeleton[] = [rect(0, 0, 120, 84, { backgroundColor: "#ffa8a8" })];
      for (let r = 1; r < 4; r++) els.push(poly([[0, r * 21], [120, r * 21]], { strokeWidth: 1 }));
      for (let r = 0; r < 4; r++) {
        const off = r % 2 === 0 ? 30 : 15;
        for (let x = off; x < 120; x += 30) els.push(poly([[x, r * 21], [x, r * 21 + 21]], { strokeWidth: 1 }));
      }
      els.push(label(60, 92, "Firewall"));
      return els;
    },
  },
  {
    id: "hld-router",
    name: "Router",
    category: "hld",
    keywords: "router network gateway",
    build: () => [
      ellipse(0, 0, 110, 56, { backgroundColor: "#a5d8ff" }),
      arrow(55, 28, [[0, 0], [-34, -14]], { endArrowhead: "triangle", strokeWidth: 1.5 }),
      arrow(55, 28, [[0, 0], [34, -14]], { endArrowhead: "triangle", strokeWidth: 1.5 }),
      arrow(55, 28, [[0, 0], [-34, 14]], { endArrowhead: "triangle", strokeWidth: 1.5 }),
      arrow(55, 28, [[0, 0], [34, 14]], { endArrowhead: "triangle", strokeWidth: 1.5 }),
      label(55, 64, "Router"),
    ],
  },
  {
    id: "hld-switch",
    name: "Switch",
    category: "hld",
    keywords: "switch network lan",
    build: () => [
      rect(0, 0, 130, 50, { backgroundColor: "#a5d8ff", roundness: { type: 3 } }),
      arrow(20, 16, [[0, 0], [44, 0]], { endArrowhead: "triangle", strokeWidth: 1.5 }),
      arrow(110, 16, [[0, 0], [-44, 0]], { endArrowhead: "triangle", strokeWidth: 1.5 }),
      arrow(64, 34, [[0, 0], [-44, 0]], { endArrowhead: "triangle", strokeWidth: 1.5 }),
      arrow(66, 34, [[0, 0], [44, 0]], { endArrowhead: "triangle", strokeWidth: 1.5 }),
      label(65, 58, "Switch"),
    ],
  },
  {
    id: "hld-dns",
    name: "DNS",
    category: "hld",
    keywords: "dns route53 domain",
    build: () => [rect(0, 0, 90, 70, { backgroundColor: "#eebefa", roundness: { type: 3 } }), ctext(45, 22, "DNS", { fontSize: 20, fontFamily: MONO }), label(45, 78, "DNS")],
  },
  {
    id: "hld-search",
    name: "Search index",
    category: "hld",
    keywords: "elasticsearch opensearch index search",
    build: () => [
      rect(0, 0, 90, 90, { backgroundColor: "#c3fae8", roundness: { type: 3 } }),
      ellipse(20, 16, 40, 40, { strokeWidth: 3 }),
      poly([[54, 50], [72, 70]], { strokeWidth: 4 }),
      label(45, 98, "Search"),
    ],
  },
  {
    id: "hld-region",
    name: "Region / VPC",
    category: "hld",
    keywords: "vpc region subnet zone boundary group",
    build: () => [rect(0, 0, 420, 260, { strokeStyle: "dashed", strokeColor: "#1971c2", roundness: { type: 3 } }), text(14, 10, "VPC · ap-south-1", { fontSize: 15, strokeColor: "#1971c2" })],
  },
];

// ───────────────────────────── end devices ─────────────────────────────

const DEVICES: LibraryShape[] = [
  {
    id: "dev-user",
    name: "User",
    category: "devices",
    keywords: "person client customer human",
    build: () => [
      ellipse(22, 0, 36, 36, { backgroundColor: "#ffe8cc" }),
      poly([...arc(40, 82, 40, 38, Math.PI, 2 * Math.PI, 20), [80, 82], [0, 82]] as [number, number][], { closed: true, backgroundColor: "#ffe8cc" }),
      label(40, 90, "User"),
    ],
  },
  { id: "dev-actor", name: "User (stick)", category: "devices", keywords: "actor person", build: () => stickActor("User") },
  {
    id: "dev-laptop",
    name: "Laptop",
    category: "devices",
    keywords: "laptop computer client",
    build: () => [
      rect(14, 0, 112, 72, { backgroundColor: "#343a40", roundness: { type: 3 } }),
      rect(20, 6, 100, 60, { backgroundColor: "#a5d8ff", strokeWidth: 1 }),
      poly([[0, 82], [14, 72], [126, 72], [140, 82]], { closed: true, backgroundColor: "#ced4da" }),
      label(70, 90, "Laptop"),
    ],
  },
  {
    id: "dev-desktop",
    name: "Desktop",
    category: "devices",
    keywords: "desktop pc monitor workstation",
    build: () => [
      rect(0, 0, 130, 82, { backgroundColor: "#343a40", roundness: { type: 3 } }),
      rect(7, 7, 116, 64, { backgroundColor: "#a5d8ff", strokeWidth: 1 }),
      poly([[55, 82], [50, 102], [80, 102], [75, 82]], { closed: true, backgroundColor: "#ced4da" }),
      poly([[36, 104], [94, 104]], { strokeWidth: 3 }),
      label(65, 112, "Desktop"),
    ],
  },
  {
    id: "dev-phone",
    name: "Mobile phone",
    category: "devices",
    keywords: "phone mobile ios android smartphone",
    build: () => [
      rect(0, 0, 56, 100, { backgroundColor: "#343a40", roundness: { type: 3 } }),
      rect(5, 12, 46, 74, { backgroundColor: "#a5d8ff", strokeWidth: 1 }),
      poly([[20, 6], [36, 6]], { strokeWidth: 2, strokeColor: "#adb5bd" }),
      ellipse(23, 89, 10, 8, { strokeColor: "#adb5bd", strokeWidth: 1 }),
      label(28, 108, "Mobile"),
    ],
  },
  {
    id: "dev-tablet",
    name: "Tablet",
    category: "devices",
    keywords: "tablet ipad",
    build: () => [
      rect(0, 0, 90, 116, { backgroundColor: "#343a40", roundness: { type: 3 } }),
      rect(6, 8, 78, 96, { backgroundColor: "#a5d8ff", strokeWidth: 1 }),
      ellipse(41, 106, 8, 7, { strokeColor: "#adb5bd", strokeWidth: 1 }),
      label(45, 124, "Tablet"),
    ],
  },
  {
    id: "dev-browser",
    name: "Web browser",
    category: "devices",
    keywords: "browser web app spa frontend",
    build: () => [
      rect(0, 0, 160, 110, { backgroundColor: "#ffffff", roundness: { type: 3 } }),
      poly([[0, 22], [160, 22]]),
      ellipse(8, 7, 8, 8, { backgroundColor: "#ff6b6b", strokeColor: "#ff6b6b" }),
      ellipse(20, 7, 8, 8, { backgroundColor: "#fcc419", strokeColor: "#fcc419" }),
      ellipse(32, 7, 8, 8, { backgroundColor: "#51cf66", strokeColor: "#51cf66" }),
      rect(48, 5, 100, 12, { backgroundColor: "#f1f3f5", strokeWidth: 1, roundness: { type: 3 } }),
      rect(12, 34, 60, 64, { backgroundColor: "#e7f5ff", strokeWidth: 1 }),
      poly([[84, 40], [148, 40]], { strokeWidth: 1 }),
      poly([[84, 54], [140, 54]], { strokeWidth: 1 }),
      poly([[84, 68], [148, 68]], { strokeWidth: 1 }),
      label(80, 118, "Web app"),
    ],
  },
  {
    id: "dev-iot",
    name: "IoT device",
    category: "devices",
    keywords: "iot sensor embedded device",
    build: () => [
      rect(0, 26, 80, 60, { backgroundColor: "#c3fae8", roundness: { type: 3 } }),
      poly([[40, 26], [40, 6]]),
      poly(arc(40, 6, 14, 10, Math.PI * 1.15, Math.PI * 1.85, 8) as [number, number][], { strokeWidth: 1 }),
      poly(arc(40, 6, 24, 16, Math.PI * 1.15, Math.PI * 1.85, 8) as [number, number][], { strokeWidth: 1 }),
      ellipse(30, 46, 20, 20, { backgroundColor: "#2f9e44", strokeColor: "#2f9e44" }),
      label(40, 94, "IoT device"),
    ],
  },
  {
    id: "dev-printer",
    name: "Printer",
    category: "devices",
    keywords: "printer office",
    build: () => [
      rect(20, 0, 80, 26, { backgroundColor: "#ffffff" }),
      rect(0, 24, 120, 50, { backgroundColor: "#ced4da", roundness: { type: 3 } }),
      rect(20, 60, 80, 30, { backgroundColor: "#ffffff" }),
      label(60, 98, "Printer"),
    ],
  },
];

export const SHAPE_LIBRARY: LibraryShape[] = [...UML, ...RELATIONS, ...HLD, ...DEVICES];

export const LIBRARY_CATEGORIES: { id: LibraryCategory; label: string; hint: string }[] = [
  { id: "uml", label: "UML", hint: "Low-level design: classes, use cases, sequence, state & activity" },
  { id: "relations", label: "Relations", hint: "UML & ER connectors" },
  { id: "hld", label: "Architecture", hint: "High-level design: data stores, compute, networking" },
  { id: "devices", label: "Devices", hint: "End users and client devices" },
];

/** Converted elements: re-centre labelled text, then put everything in one fresh group. */
export function finalizeShape<T extends { type: string; x: number; width: number; customData?: Record<string, unknown>; groupIds?: readonly string[] }>(
  els: T[],
  groupId: string,
): T[] {
  return els.map((e) => {
    const out = { ...e } as T & { customData?: Record<string, unknown> };
    const cx = e.customData?.folioCenterX;
    if (e.type === "text" && typeof cx === "number") out.x = cx - e.width / 2;
    if (out.customData) {
      const rest = { ...out.customData };
      delete rest.folioCenterX;
      out.customData = Object.keys(rest).length ? rest : undefined;
    }
    out.groupIds = [groupId];
    return out;
  });
}
