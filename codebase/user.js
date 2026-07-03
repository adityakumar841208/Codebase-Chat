const users = [
  {
    id: 1,
    name: "Aditya",
    email: "admin@test.com"
  }
];

function getUserById(id) {
  return users.find(user => user.id === id);
}

module.exports = {
  getUserById
};