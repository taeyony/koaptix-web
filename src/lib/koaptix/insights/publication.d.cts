export function publicArticles<T>(edition: {version:number;preview:boolean;articles:T[]}, localPreview?:boolean): T[];
export function isPublished(article: unknown): boolean;
