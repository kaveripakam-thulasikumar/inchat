export const SECURITY_QUESTIONS = [
  'What was the name of your first pet?',
  "What is your mother's maiden name?",
  'What city were you born in?',
  'What is the name of your first school?',
  'What is your favorite food?'
];

export const normalizeSecurityAnswer = (answer: string) => answer.trim().toLowerCase().replace(/\s+/g, ' ');
