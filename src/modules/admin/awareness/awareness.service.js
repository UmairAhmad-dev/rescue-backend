import prisma from "../../../config/prisma.js";
import ApiError from "../../../utils/ApiError.js";
import { parsePagination } from "../shared/admin.helpers.js";

// 7. GET ALL AWARENESS ARTICLES (ADMIN)
// ======================================================

export const getAllAwarenessArticles = async (query = {}) => {
  const { page, limit, skip } = parsePagination(query);

  const where = {};

  if (query.category) {
    where.category = query.category;
  }

  if (query.search && String(query.search).trim()) {
    const search = String(query.search).trim();

    where.OR = [
      {
        title: {
          contains: search,
          mode: "insensitive",
        },
      },
      {
        summary: {
          contains: search,
          mode: "insensitive",
        },
      },
    ];
  }

  if (query.approval === "approved") {
    where.isApproved = true;
  } else if (query.approval === "pending") {
    where.isApproved = false;
  }

  if (query.publication === "published") {
    where.isPublished = true;
  } else if (query.publication === "unpublished") {
    where.isPublished = false;
  }

  const [total, articles] = await Promise.all([
    prisma.awarenessArticle.count({ where }),

    prisma.awarenessArticle.findMany({
      where,
      skip,
      take: limit,
      orderBy: {
        createdAt: "desc",
      },
    }),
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

// ======================================================
// 8. CREATE AWARENESS ARTICLE
// ======================================================

export const createAwarenessArticle = async (data) => {
  const {
    title,
    summary,
    content,
    category,
    language,
    source,
  } = data;

  if (
    !title?.trim() ||
    !content?.trim() ||
    !category
  ) {
    throw ApiError.badRequest(
      "Title, content and category are required",
      "ARTICLE_FIELDS_REQUIRED"
    );
  }

  const categories = [
    "EMERGENCY_GUIDE",
    "FIRST_AID",
    "APP_GUIDE",
    "SAFETY_TIPS",
  ];

  if (!categories.includes(category)) {
    throw ApiError.badRequest(
      "Invalid awareness article category",
      "INVALID_ARTICLE_CATEGORY"
    );
  }

  return prisma.awarenessArticle.create({
    data: {
      title: title.trim(),
      summary: summary?.trim() || null,
      content: content.trim(),
      category,
      language: language?.trim() || "en",
      source: source?.trim() || null,

      // New articles require approval before publication.
      isApproved: false,
      isPublished: false,
    },
  });
};

// ======================================================
// 9. UPDATE AWARENESS ARTICLE
// ======================================================

export const updateAwarenessArticle = async (articleId, data) => {
  const existing = await prisma.awarenessArticle.findUnique({
    where: {
      id: articleId,
    },
  });

  if (!existing) {
    throw ApiError.notFound(
      "Awareness article not found",
      "ARTICLE_NOT_FOUND"
    );
  }

  const allowedFields = [
    "title",
    "summary",
    "content",
    "category",
    "language",
    "source",
  ];

  const updateData = {};

  for (const field of allowedFields) {
    if (data[field] !== undefined) {
      updateData[field] = data[field];
    }
  }

  if (
    updateData.title !== undefined &&
    (!updateData.title || !updateData.title.trim())
  ) {
    throw ApiError.badRequest(
      "Article title cannot be empty",
      "INVALID_ARTICLE_TITLE"
    );
  }

  if (
    updateData.content !== undefined &&
    (!updateData.content || !updateData.content.trim())
  ) {
    throw ApiError.badRequest(
      "Article content cannot be empty",
      "INVALID_ARTICLE_CONTENT"
    );
  }

  if (updateData.category !== undefined) {
    const categories = [
      "EMERGENCY_GUIDE",
      "FIRST_AID",
      "APP_GUIDE",
      "SAFETY_TIPS",
    ];

    if (!categories.includes(updateData.category)) {
      throw ApiError.badRequest(
        "Invalid awareness article category",
        "INVALID_ARTICLE_CATEGORY"
      );
    }
  }

  if (updateData.title !== undefined) {
    updateData.title = updateData.title.trim();
  }

  if (updateData.content !== undefined) {
    updateData.content = updateData.content.trim();
  }

  if (updateData.summary !== undefined) {
    updateData.summary = updateData.summary?.trim() || null;
  }

  if (updateData.language !== undefined) {
    updateData.language = updateData.language.trim();
  }

  if (updateData.source !== undefined) {
    updateData.source = updateData.source?.trim() || null;
  }

  // Editing an article invalidates its previous approval.
  if (Object.keys(updateData).length > 0) {
    updateData.isApproved = false;
    updateData.isPublished = false;
    updateData.approvedBy = null;
    updateData.approvedAt = null;
    updateData.publishedAt = null;
  }

  return prisma.awarenessArticle.update({
    where: {
      id: articleId,
    },
    data: updateData,
  });
};

// ======================================================
// 10. APPROVE AWARENESS ARTICLE
// ======================================================

export const approveAwarenessArticle = async (
  articleId,
  adminId
) => {
  const article = await prisma.awarenessArticle.findUnique({
    where: {
      id: articleId,
    },
  });

  if (!article) {
    throw ApiError.notFound(
      "Awareness article not found",
      "ARTICLE_NOT_FOUND"
    );
  }

  return prisma.awarenessArticle.update({
    where: {
      id: articleId,
    },
    data: {
      isApproved: true,
      approvedBy: adminId,
      approvedAt: new Date(),
    },
  });
};

// ======================================================
// 11. PUBLISH AWARENESS ARTICLE
// ======================================================

export const publishAwarenessArticle = async (articleId) => {
  const article = await prisma.awarenessArticle.findUnique({
    where: {
      id: articleId,
    },
  });

  if (!article) {
    throw ApiError.notFound(
      "Awareness article not found",
      "ARTICLE_NOT_FOUND"
    );
  }

  if (!article.isApproved) {
    throw ApiError.badRequest(
      "Article must be approved before publication",
      "ARTICLE_NOT_APPROVED"
    );
  }

  return prisma.awarenessArticle.update({
    where: {
      id: articleId,
    },
    data: {
      isPublished: true,
      publishedAt: new Date(),
    },
  });
};

// ======================================================
// 12. UNPUBLISH AWARENESS ARTICLE
// ======================================================

export const unpublishAwarenessArticle = async (articleId) => {
  const article = await prisma.awarenessArticle.findUnique({
    where: {
      id: articleId,
    },
  });

  if (!article) {
    throw ApiError.notFound(
      "Awareness article not found",
      "ARTICLE_NOT_FOUND"
    );
  }

  return prisma.awarenessArticle.update({
    where: {
      id: articleId,
    },
    data: {
      isPublished: false,
      publishedAt: null,
    },
  });
};

// ======================================================
// 13. DELETE AWARENESS ARTICLE
// ======================================================

export const deleteAwarenessArticle = async (articleId) => {
  const article = await prisma.awarenessArticle.findUnique({
    where: {
      id: articleId,
    },
  });

  if (!article) {
    throw ApiError.notFound(
      "Awareness article not found",
      "ARTICLE_NOT_FOUND"
    );
  }

  await prisma.awarenessArticle.delete({
    where: {
      id: articleId,
    },
  });

  return {
    id: articleId,
  };
};
