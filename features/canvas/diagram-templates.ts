/**
 * Technical diagram templates. Flowcharts, sequence and class (UML) diagrams are written in
 * Mermaid and converted to native, editable canvas elements. Architecture and network diagrams
 * use Mermaid flowcharts with subgraphs. Database diagrams use a small table DSL built directly
 * from canvas primitives (Mermaid ER diagrams can't be converted to editable shapes).
 */

export type DiagramTemplate = {
  id: string;
  name: string;
  description: string;
  language: "mermaid" | "tables";
  source: string;
};

export const DIAGRAM_TEMPLATES: DiagramTemplate[] = [
  {
    id: "flowchart",
    name: "Flowchart",
    description: "Decisions and process steps",
    language: "mermaid",
    source: `flowchart TD
  A([Start]) --> B[Receive request]
  B --> C{Authenticated?}
  C -- Yes --> D[Load workspace]
  C -- No --> E[Redirect to sign in]
  D --> F[(Database)]
  F --> G([Done])
  E --> G`,
  },
  {
    id: "architecture",
    name: "System architecture",
    description: "Clients, edge, services and data stores",
    language: "mermaid",
    source: `flowchart LR
  subgraph Clients
    W[Web app]
    M[Mobile app]
  end
  subgraph Edge
    CDN[CDN]
    GW[API gateway]
  end
  subgraph Services
    AUTH[Auth service]
    API[Core API]
    WORK[Worker]
  end
  subgraph Data
    DB[(PostgreSQL)]
    CACHE[(Redis)]
    OBJ[(Object storage)]
    Q[[Queue]]
  end
  W --> CDN --> GW
  M --> GW
  GW --> AUTH
  GW --> API
  API --> DB
  API --> CACHE
  API --> OBJ
  API --> Q --> WORK
  WORK --> DB`,
  },
  {
    id: "network",
    name: "Network",
    description: "Zones, firewalls, load balancers",
    language: "mermaid",
    source: `flowchart TB
  NET((Internet)) --> FW[Firewall]
  FW --> LB[Load balancer]
  subgraph DMZ
    LB
  end
  subgraph Private subnet
    S1[App server 1]
    S2[App server 2]
    DB[(Primary DB)]
    RP[(Replica)]
  end
  LB --> S1
  LB --> S2
  S1 --> DB
  S2 --> DB
  DB -.-> RP`,
  },
  {
    id: "sequence",
    name: "Sequence diagram",
    description: "Messages between participants over time",
    language: "mermaid",
    source: `sequenceDiagram
  participant U as User
  participant B as Browser
  participant S as Server
  participant D as Database
  U->>B: Paste screenshot
  B->>S: POST /api/uploads
  S->>D: Insert attachment
  D-->>S: id
  S-->>B: 201 Created
  B-->>U: Image on canvas`,
  },
  {
    id: "class",
    name: "Class diagram (UML)",
    description: "Classes, fields and relationships",
    language: "mermaid",
    source: `classDiagram
  class User {
    +String id
    +String email
    +signIn()
  }
  class Item {
    +String id
    +String title
    +save()
  }
  class Canvas
  class Document
  User "1" --> "*" Item : owns
  Item <|-- Canvas
  Item <|-- Document`,
  },
  {
    id: "database",
    name: "Database (ER)",
    description: "Tables, columns and foreign keys",
    language: "tables",
    source: `users: id PK, email, name, created_at
items: id PK, owner_id FK, title, kind, content
share_links: id PK, item_id FK, token, enabled
attachments: id PK, owner_id FK, storage_key, mime_type

items.owner_id -> users.id
share_links.item_id -> items.id
attachments.owner_id -> users.id`,
  },
];

type Skeleton = Record<string, unknown>;

/** Parses the table DSL into Excalidraw element skeletons (rectangles, text and bound arrows). */
export function tablesToSkeleton(source: string): Skeleton[] {
  const tables: { name: string; cols: string[] }[] = [];
  const rels: { from: string; to: string; label: string }[] = [];
  for (const raw of source.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const rel = line.match(/^([\w]+)\.([\w]+)\s*->\s*([\w]+)\.([\w]+)$/);
    if (rel) {
      rels.push({ from: rel[1], to: rel[3], label: `${rel[2]} → ${rel[4]}` });
      continue;
    }
    const t = line.match(/^([\w]+)\s*:\s*(.*)$/);
    if (t) tables.push({ name: t[1], cols: t[2].split(",").map((c) => c.trim()).filter(Boolean) });
  }
  const out: Skeleton[] = [];
  const width = 220;
  const rowH = 26;
  const headH = 36;
  const gapX = 120;
  const gapY = 80;
  const perRow = Math.max(1, Math.ceil(Math.sqrt(tables.length)));
  const rowHeights: number[] = [];
  tables.forEach((t, i) => {
    const r = Math.floor(i / perRow);
    rowHeights[r] = Math.max(rowHeights[r] ?? 0, headH + t.cols.length * rowH + 12);
  });
  tables.forEach((t, i) => {
    const col = i % perRow;
    const r = Math.floor(i / perRow);
    const x = col * (width + gapX);
    const y = rowHeights.slice(0, r).reduce((a, b) => a + b + gapY, 0);
    const h = headH + t.cols.length * rowH + 12;
    out.push({
      type: "rectangle",
      id: `tbl-${t.name}`,
      x,
      y,
      width,
      height: h,
      strokeColor: "#1e1e1e",
      backgroundColor: "#ffffff",
      fillStyle: "solid",
      roughness: 0,
      roundness: { type: 3 },
    });
    out.push({
      type: "rectangle",
      x,
      y,
      width,
      height: headH,
      strokeColor: "#1e1e1e",
      backgroundColor: "#e7f5ff",
      fillStyle: "solid",
      roughness: 0,
      label: { text: t.name, fontSize: 18, fontFamily: 2 },
    });
    out.push({
      type: "text",
      x: x + 12,
      y: y + headH + 8,
      text: t.cols.join("\n"),
      fontSize: 16,
      fontFamily: 3,
      lineHeight: rowH / 16,
    });
  });
  for (const r of rels) {
    if (!tables.some((t) => t.name === r.from) || !tables.some((t) => t.name === r.to)) continue;
    out.push({
      type: "arrow",
      x: 0,
      y: 0,
      start: { id: `tbl-${r.from}` },
      end: { id: `tbl-${r.to}` },
      strokeColor: "#1971c2",
      roughness: 0,
      endArrowhead: "triangle",
      label: { text: r.label, fontSize: 14 },
    });
  }
  return out;
}
