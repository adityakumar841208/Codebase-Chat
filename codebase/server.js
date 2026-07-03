import express from 'express';
import { login } from './auth';
import { getUserById } from './user';
import { getProducts } from './database';

const app = express();

app.get("/login", (req, res) => {
  const result = login(
    req.query.email,
    req.query.password
  );

  res.json(result);
});

app.get("/user/:id", (req, res) => {
  const user = getUserById(
    Number(req.params.id)
  );

  res.json(user);
});

app.get("/products", (req, res) => {
  res.json(getProducts());
});

app.listen(3000);