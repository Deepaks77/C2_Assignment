// Writes the LangGraph diagram (Mermaid) generated from the compiled graph to graph.md (next to the README).
import fs from 'node:fs';
import path from 'node:path';
import { PROJECT_DIR } from '../src/config.js';
import { buildGraph } from '../src/agent/graph.js';

const graph = await buildGraph().getGraphAsync();
const mermaid = graph.drawMermaid();
const out = path.join(PROJECT_DIR, 'graph.md');
fs.writeFileSync(
  out,
  `# LangGraph agent\n\nGenerated from the compiled graph by \`npm run graph\` (backend/scripts/draw-graph.js).\n\n\`\`\`mermaid\n${mermaid}\n\`\`\`\n`
);
console.log(mermaid);
console.log(`\nWrote ${path.relative(PROJECT_DIR, out)}`);
