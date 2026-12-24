export const errorHandler = (err, req, res, next) => {
  console.error(err);

  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      error: 'Invalid session ID format',
    });
  }

  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({
      success: false,
      error: messages.join(', '),
    });
  }

  return res.status(err.statusCode || 500).json({
    success: false,
    error: err.message || 'Internal server error',
  });
};
