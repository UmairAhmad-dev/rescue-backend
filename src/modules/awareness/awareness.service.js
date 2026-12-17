
import prisma from "../../config/prisma.js";
import ApiError from "../../utils/ApiError.js";

const articleSelect = {
  id: true,
  title: true,
  summary: true,
  content: true,
  category: true,
  language: true,
  source: true,
  publishedAt: true,
  createdAt: true,
};

function normalizePositiveInteger(value, fallback) {
  const number = Number(value);

  return Number.isSafeInteger(number) && number > 0
    ? number
    : fallback;
}

export const getPublishedArticles = async ({
  category,
  language = "en",
  page = 1,
  limit = 10,
}) => {
  // Convert query values to actual numbers before using Prisma.
  const safePage = normalizePositiveInteger(page, 1);
  const safeLimit = normalizePositiveInteger(limit, 10);

  const where = {
    isApproved: true,
    isPublished: true,
    language,
    ...(category ? { category } : {}),
  };

  const skip = (safePage - 1) * safeLimit;

  const [articles, total] = await prisma.$transaction([
    prisma.awarenessArticle.findMany({
      where,
      select: articleSelect,
      orderBy: [
        { publishedAt: "desc" },
        { createdAt: "desc" },
      ],
      skip,
      take: safeLimit,
    }),

    prisma.awarenessArticle.count({
      where,
    }),
  ]);

  return {
    articles,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.ceil(total / safeLimit),
    },
  };
};

export const getPublishedArticleById = async (articleId) => {
  const article = await prisma.awarenessArticle.findFirst({
    where: {
      id: articleId,
      isApproved: true,
      isPublished: true,
    },
    select: articleSelect,
  });

  if (!article) {
    throw ApiError.notFound(
      "Awareness article not found",
      "ARTICLE_NOT_FOUND"
    );
  }

  return article;
};
