
export const sendSuccess = (
  res,
  {
    data = null,
    message = "Request successful",
    statusCode = 200,
  } = {}
) => {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
  });
};
