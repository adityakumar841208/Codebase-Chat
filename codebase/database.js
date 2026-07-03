const products = [
  {
    id: 1,
    name: "Laptop",
    price: 50000
  },
  {
    id: 2,
    name: "Mouse",
    price: 500
  }
];

function getProducts() {
  return products;
}

module.exports = {
  getProducts
};