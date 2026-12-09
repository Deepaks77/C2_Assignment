// The access rules. This is the ONLY place that decides who can see what.
// Every document has a team tag: "hr", "finance" or "all".
const ACCESS_RULES = {
  hr: ['hr', 'all'], // HR key sees HR documents + documents for everyone
  finance: ['finance', 'all'], // Finance key sees Finance documents + documents for everyone
  general: ['all'], // General key sees only documents for everyone
};

// Which document tags can this team see?
export function allowedTags(team) {
  const tags = ACCESS_RULES[team];
  if (!tags) throw new Error('Unknown team'); // unknown team -> see nothing
  return tags;
}

// Can this team see a document with this tag?
export function canSee(team, docTeam) {
  return allowedTags(team).includes(docTeam);
}
