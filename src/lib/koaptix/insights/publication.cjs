function isPublished(article) {
  return article?.status === "published" && article.dataClass === "public-real" && article.validated === true;
}
function publicArticles(edition, localPreview = false) {
  if (edition.version !== 1 || (edition.preview && !localPreview)) return [];
  const visible = edition.preview && localPreview
    ? a => isPublished(a) || (a.status === "review" && a.validated === true && ["public-real","example"].includes(a.dataClass))
    : isPublished;
  return edition.articles.filter(visible).sort((a,b) => b.publishedAt.localeCompare(a.publishedAt) || a.slug.localeCompare(b.slug));
}
module.exports = { isPublished, publicArticles };
