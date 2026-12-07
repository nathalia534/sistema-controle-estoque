import { json, type RequestHandler } from "express";

const exigirJson: RequestHandler = (req, res, next) => {
  if (req.is("application/json") === false) {
    res.status(415).json({ erro: "Envie o corpo como application/json." });
    return;
  }

  next();
};

export const receberJson = [exigirJson, json({ limit: "16kb" })];
