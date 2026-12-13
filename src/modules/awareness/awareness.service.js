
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

export const getPublishedArticles = async ({
  category,
  language = "en",
  page = 1,
  limit = 10,
}) => {
  const where = {
    isApproved: true,
    isPublished: true,
    language,
    ...(category ? { category } : {}),
  };

  const skip = (page - 1) * limit;

  const [articles, total] = await prisma.$transaction([
    prisma.awarenessArticle.findMany({
      where,
      select: articleSelect,
      orderBy: { publishedAt: "desc" },
      skip,
      take: limit,
    }),

    prisma.awarenessArticle.count({ where }),
  ]);

  return {
    articles,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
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
