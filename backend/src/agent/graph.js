// The LangGraph agent: a set of steps (nodes) and arrows (edges) between them.
//
//   START -> route -> retrieve -> grade -> generate -> verify -> END
//              |                    |                    |
//              |                    +-> rewrite (once) --+-> back to retrieve
//              +-> refuse <---------+--------------------+  (when there is no good answer)
//
// All nodes share one "state" object. Each node returns the fields it wants to change.
import { StateGraph, Annotation, START, END } from '@langchain/langgraph';
import { routeNode } from './nodes/route.js';
import { retrieveNode } from './nodes/retrieve.js';
import { gradeNode } from './nodes/grade.js';
import { rewriteNode } from './nodes/rewrite.js';
import { generateNode } from './nodes/generate.js';
import { verifyNode } from './nodes/verify.js';
import { refuseNode } from './nodes/refuse.js';
import { IDK } from './prompts.js';

// The shared state. A plain Annotation() keeps the latest value a node returned.
const AgentState = Annotation.Root({
  question: Annotation(), // the user's question
  routeDecision: Annotation(), // "knowledge" or "off_topic"
  query: Annotation(), // the search query
  rewrites: Annotation(), // how many times we rewrote the query (max 1)
  docs: Annotation(), // sections found by the search
  relevantDocs: Annotation(), // sections that passed the grade step
  sufficient: Annotation(), // do the relevant sections fully answer the question?
  draft: Annotation(), // Claude's answer before checking
  status: Annotation(), // "answered" or "no_answer"
  answer: Annotation(),
  citations: Annotation(),
  // "path" is different: we ADD each node's name to the list, to see which steps ran.
  path: Annotation({ reducer: (list, newItems) => list.concat(newItems), default: () => [] }),
});

// Decide where to go after "route"
function afterRoute(state) {
  if (state.routeDecision === 'knowledge') return 'retrieve';
  return 'refuse';
}

// Decide where to go after "grade"
function afterGrade(state) {
  if (state.sufficient) return 'generate'; // good sections found
  if (state.rewrites < 1) return 'rewrite'; // try one more time with a better query
  if (state.relevantDocs.length > 0) return 'generate'; // answer the part we found
  return 'refuse'; // nothing useful
}

// Decide where to go after "verify"
function afterVerify(state) {
  if (state.status === 'answered') return END;
  return 'refuse';
}

export function buildGraph() {
  const graph = new StateGraph(AgentState);

  graph.addNode('route', routeNode);
  graph.addNode('retrieve', retrieveNode);
  graph.addNode('grade', gradeNode);
  graph.addNode('rewrite', rewriteNode);
  graph.addNode('generate', generateNode);
  graph.addNode('verify', verifyNode);
  graph.addNode('refuse', refuseNode);

  graph.addEdge(START, 'route');
  graph.addConditionalEdges('route', afterRoute, ['retrieve', 'refuse']);
  graph.addEdge('retrieve', 'grade');
  graph.addConditionalEdges('grade', afterGrade, ['generate', 'rewrite', 'refuse']);
  graph.addEdge('rewrite', 'retrieve');
  graph.addEdge('generate', 'verify');
  graph.addConditionalEdges('verify', afterVerify, ['refuse', END]);
  graph.addEdge('refuse', END);

  return graph.compile();
}

const agent = buildGraph();

// Answers one question for one user. `user` = { keyId, team, requestId } from the API key.
export async function ask(user, question) {
  const startState = { question: question, rewrites: 0, docs: [], relevantDocs: [] };
  // We also pass the user, so the retrieve node knows which team's documents to search.
  const final = await agent.invoke(startState, { configurable: { user: user } });

  if (final.status === 'answered') {
    return { status: 'answered', answer: final.answer, citations: final.citations, path: final.path };
  }
  return { status: 'no_answer', answer: IDK, citations: [], path: final.path };
}
