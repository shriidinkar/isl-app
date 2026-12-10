export interface QaTestCase {
  id: number;
  lang: "en" | "hi";
  input: string;
  expectedGloss: string[];
  expectedQuestion?: boolean;
  category: string;
}

// 30 Bilingual Test Sentences (includes all 15 cases from backend/tests/test_gloss.py + 15 expanded QA cases)
export const QA_TEST_CASES: QaTestCase[] = [
  // Core English test suite (from test_gloss.py)
  { id: 1, lang: "en", input: "I am going to school", expectedGloss: ["I", "SCHOOL", "GO"], expectedQuestion: false, category: "Grammar SOV" },
  { id: 2, lang: "en", input: "Hello my name is Priya", expectedGloss: ["HELLO", "MY", "NAME", "#PRIYA"], expectedQuestion: false, category: "Fingerspelling" },
  { id: 3, lang: "en", input: "What is your name?", expectedGloss: ["YOUR", "NAME", "WHAT"], expectedQuestion: true, category: "WH-Question" },
  { id: 4, lang: "en", input: "I will eat tomorrow", expectedGloss: ["TOMORROW", "I", "EAT"], expectedQuestion: false, category: "Time Fronting" },
  { id: 5, lang: "en", input: "I don't want water", expectedGloss: ["I", "WATER", "WANT", "NO"], expectedQuestion: false, category: "Negation" },
  { id: 6, lang: "en", input: "Thank you teacher", expectedGloss: ["THANK-YOU", "TEACHER"], expectedQuestion: false, category: "Phrase Merge" },
  { id: 7, lang: "en", input: "The teachers are learning", expectedGloss: ["TEACHER", "LEARN"], expectedQuestion: false, category: "Lemmatization" },
  { id: 8, lang: "en", input: "no", expectedGloss: ["NO"], expectedQuestion: false, category: "Single Token" },

  // Expanded English sentences
  { id: 9, lang: "en", input: "Good morning my friend", expectedGloss: ["GOOD-MORNING", "MY", "FRIEND"], expectedQuestion: false, category: "Greeting" },
  { id: 10, lang: "en", input: "Where is the hospital?", expectedGloss: ["HOSPITAL", "WHERE"], expectedQuestion: true, category: "Health / WH" },
  { id: 11, lang: "en", input: "Today my mother needs medicine", expectedGloss: ["TODAY", "MY", "MOTHER", "MEDICINE", "NEED"], expectedQuestion: false, category: "Health / Time" },
  { id: 12, lang: "en", input: "We need two books", expectedGloss: ["WE", "TWO", "BOOK", "NEED"], expectedQuestion: false, category: "Numbers & Plural" },
  { id: 13, lang: "en", input: "Please help my father", expectedGloss: ["PLEASE", "HELP", "MY", "FATHER"], expectedQuestion: false, category: "Request" },
  { id: 14, lang: "en", input: "Students are playing at home", expectedGloss: ["STUDENT", "HOME", "PLAY"], expectedQuestion: false, category: "School / Home" },
  { id: 15, lang: "en", input: "Yesterday I saw the doctor", expectedGloss: ["YESTERDAY", "I", "DOCTOR", "SEE"], expectedQuestion: false, category: "Past Time" },

  // Core Hindi test suite (from test_gloss.py)
  { id: 16, lang: "hi", input: "मैं स्कूल जाता हूँ", expectedGloss: ["I", "SCHOOL", "GO"], expectedQuestion: false, category: "Hindi Inflection" },
  { id: 17, lang: "hi", input: "मैं कल स्कूल जाऊँगा", expectedGloss: ["TOMORROW", "I", "SCHOOL", "GO"], expectedQuestion: false, category: "Kal Disambiguation (Future)" },
  { id: 18, lang: "hi", input: "मैं कल स्कूल गया था", expectedGloss: ["YESTERDAY", "I", "SCHOOL", "GO"], expectedQuestion: false, category: "Kal Disambiguation (Past)" },
  { id: 19, lang: "hi", input: "मैं खाना खाता हूँ", expectedGloss: ["I", "FOOD", "EAT"], expectedQuestion: false, category: "Khana Disambiguation" },
  { id: 20, lang: "hi", input: "मेरा नाम प्रिया है", expectedGloss: ["MY", "NAME", "#PRIYA"], expectedQuestion: false, category: "Hindi Transliteration" },
  { id: 21, lang: "hi", input: "क्या तुम स्कूल जाते हो", expectedGloss: ["YOU", "SCHOOL", "GO"], expectedQuestion: true, category: "Yes/No Marker (क्या)" },
  { id: 22, lang: "hi", input: "शुभ रात्रि", expectedGloss: ["GOOD-NIGHT"], expectedQuestion: false, category: "Hindi Phrase" },

  // Expanded Hindi sentences
  { id: 23, lang: "hi", input: "मुझे पानी चाहिए", expectedGloss: ["I", "WATER", "WANT"], expectedQuestion: false, category: "Hindi Alias" },
  { id: 24, lang: "hi", input: "मेरी माँ घर आ रही है", expectedGloss: ["MY", "MOTHER", "HOME", "COME"], expectedQuestion: false, category: "Family / Movement" },
  { id: 25, lang: "hi", input: "तुम्हारा घर कहाँ है?", expectedGloss: ["YOUR", "HOME", "WHERE"], expectedQuestion: true, category: "Hindi WH-Question" },
  { id: 26, lang: "hi", input: "बच्चे किताब पढ़ रहे हैं", expectedGloss: ["CHILD", "BOOK", "READ"], expectedQuestion: false, category: "Plural Alias" },
  { id: 27, lang: "hi", input: "आज मुझे बुखार है", expectedGloss: ["TODAY", "I", "FEVER"], expectedQuestion: false, category: "Health / Time" },
  { id: 28, lang: "hi", input: "मम्मी खाना मत खाओ", expectedGloss: ["MOTHER", "FOOD", "EAT", "NO"], expectedQuestion: false, category: "Hindi Negation (मत)" },
  { id: 29, lang: "hi", input: "नमस्ते दोस्त", expectedGloss: ["HELLO", "FRIEND"], expectedQuestion: false, category: "Greeting" },
  { id: 30, lang: "hi", input: "हम सोमवार को स्कूल जाएंगे", expectedGloss: ["MONDAY", "WE", "SCHOOL", "GO"], expectedQuestion: false, category: "Day Fronting" },
];
