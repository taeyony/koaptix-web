import edition from "./published.json";
import { publicArticles } from "./publication.cjs";

export type Insight = {
  id: string; slug: string; title: string; summary: string; sections: string[][]; author: string; category: string;
  createdAt: string; modifiedAt: string; publishedAt: string; asOf: string; scope: string; limit: string; method: string;
  links: string[][]; sources: string[]; table: { caption: string; columns: string[]; rows: string[][] };
  featureLabel: string; featureValue: string; revision: number; revisionReason: string;
};
export const insightsOrigin = "https://www.koaptix.com";
export const isEditorialPreview = process.env.NODE_ENV === "development" && edition.preview;
export function getInsights(): Insight[] { return publicArticles(edition, isEditorialPreview); }
export function getInsight(slug: string) { return getInsights().find(article => article.slug === slug); }
export function getFeatured() { const articles=getInsights(); return articles.find(a => a.slug === edition.featured) ?? articles[0]; }
export function insightPath(article: Insight) { return "/insights/" + article.slug; }
export function issueDate(date: string) {
  return new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Seoul"}).format(new Date(date));
}
