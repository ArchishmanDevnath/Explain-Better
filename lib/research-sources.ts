// Sources for the /why page. Each was checked against Crossref (title, authors,
// year, journal) and its abstract/publisher page; links are DOIs.

export interface ResearchSource {
  id: string;
  /** One plain-English sentence. Paraphrased, never overstated. */
  finding: string;
  title: string;
  authors: string;
  year: number;
  journal: string;
  citation: string; // volume(issue), pages
  url: string;
}

export const RESEARCH_SOURCES: ResearchSource[] = [
  {
    id: "rozenblit-keil-2002",
    finding:
      "People tend to believe they understand how everyday things work in far more detail than they do, and the gap often shows up when they try to explain it step by step.",
    title: "The misunderstood limits of folk science: an illusion of explanatory depth",
    authors: "Rozenblit, L., & Keil, F.",
    year: 2002,
    journal: "Cognitive Science",
    citation: "26(5), 521–562",
    url: "https://doi.org/10.1207/s15516709cog2605_1",
  },
  {
    id: "chi-1994",
    finding:
      "In a small study, students asked to explain a text to themselves as they read showed bigger gains in understanding than students who simply read it twice.",
    title: "Eliciting self-explanations improves understanding",
    authors: "Chi, M. T. H., de Leeuw, N., Chiu, M.-H., & LaVancher, C.",
    year: 1994,
    journal: "Cognitive Science",
    citation: "18(3), 439–477",
    url: "https://doi.org/10.1207/s15516709cog1803_3",
  },
  {
    id: "fiorella-mayer-2013",
    finding:
      "Students who explained a lesson to others on video did better on a comprehension test a week later than students who only studied it.",
    title: "The relative benefits of learning by teaching and teaching expectancy",
    authors: "Fiorella, L., & Mayer, R. E.",
    year: 2013,
    journal: "Contemporary Educational Psychology",
    citation: "38(4), 281–288",
    url: "https://doi.org/10.1016/j.cedpsych.2013.06.001",
  },
  {
    id: "hinds-1999",
    finding:
      "The more expert people were, the more they underestimated how hard a task would be for a beginner, and simple tips did little to correct it.",
    title:
      "The curse of expertise: The effects of expertise and debiasing methods on prediction of novice performance",
    authors: "Hinds, P. J.",
    year: 1999,
    journal: "Journal of Experimental Psychology: Applied",
    citation: "5(2), 205–221",
    url: "https://doi.org/10.1037/1076-898X.5.2.205",
  },
  {
    id: "higgins-rholes-1978",
    finding:
      "When people shaped a description to suit their listener, their own later memory of the topic shifted towards what they had said.",
    title:
      "“Saying is believing”: Effects of message modification on memory and liking for the person described",
    authors: "Higgins, E. T., & Rholes, W. S.",
    year: 1978,
    journal: "Journal of Experimental Social Psychology",
    citation: "14(4), 363–378",
    url: "https://doi.org/10.1016/0022-1031(78)90032-X",
  },
  {
    id: "bangert-drowns-2004",
    finding:
      "Across 48 school programmes, writing to learn had a small positive effect on achievement, and how the writing was set up mattered.",
    title:
      "The effects of school-based writing-to-learn interventions on academic achievement: A meta-analysis",
    authors: "Bangert-Drowns, R. L., Hurley, M. M., & Wilkinson, B.",
    year: 2004,
    journal: "Review of Educational Research",
    citation: "74(1), 29–58",
    url: "https://doi.org/10.3102/00346543074001029",
  },
  {
    id: "fleckenstein-2023",
    finding:
      "Across 20 studies with 2,828 students, instant automated feedback had a medium positive effect on writing. Practice over more than two sessions showed a large effect; one or two sessions showed only a small one.",
    title: "Automated feedback and writing: a multi-level meta-analysis of effects on students' performance",
    authors: "Fleckenstein, J., Liebenow, L. W., & Meyer, J.",
    year: 2023,
    journal: "Frontiers in Artificial Intelligence",
    citation: "6, 1162454",
    url: "https://doi.org/10.3389/frai.2023.1162454",
  },
  {
    id: "hattie-timperley-2007",
    finding:
      "Feedback is one of the strongest influences on learning, but it can help or hurt depending on its type; feedback that shows where you are and what to do next tends to help most.",
    title: "The power of feedback",
    authors: "Hattie, J., & Timperley, H.",
    year: 2007,
    journal: "Review of Educational Research",
    citation: "77(1), 81–112",
    url: "https://doi.org/10.3102/003465430298487",
  },
];
