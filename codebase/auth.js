const users = [
  {
    id: 1,
    email: "admin@test.com",
    password: "123456"
  }
];

function login(email, password) {
  const user = users.find(
    u => u.email === email && u.password === password
  );

  if (!user) {
    return null;
  }

  return {
    token: `jwt-${user.id}`,
    user
  };
}

module.exports = {
  login
};