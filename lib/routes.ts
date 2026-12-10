export const itemHref = (i: { kind: string; id: string }) => (i.kind === "CANVAS" ? `/canvas/${i.id}` : `/doc/${i.id}`);
