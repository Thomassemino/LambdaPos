import type { Response } from "express";

export function ok<T>(res: Response, data: T, message?: string) {
  return res.json({ status: "success", message, data });
}

export function created<T>(res: Response, data: T, message?: string) {
  return res.status(201).json({ status: "success", message, data });
}

export function noContent(res: Response) {
  return res.status(204).send();
}

export function paginated<T>(
  res: Response,
  data: T[],
  pagination: { page: number; limit: number; total: number },
) {
  return res.json({
    status: "success",
    data,
    pagination: {
      ...pagination,
      pages: Math.ceil(pagination.total / pagination.limit),
    },
  });
}
