const {
  Alert,
  AppBar,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Container,
  IconButton,
  List,
  ListItem,
  ListItemSecondaryAction,
  ListItemText,
  Snackbar,
  Stack,
  TextField,
  Toolbar,
  Typography,
} = MaterialUI;

const { useEffect, useMemo, useState } = React;

function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [todos, setTodos] = useState([]);
  const [newTodo, setNewTodo] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [loginForm, setLoginForm] = useState({ username: "", password: "" });
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const completedCount = useMemo(
    () => todos.filter((todo) => todo.done).length,
    [todos]
  );

  useEffect(() => {
    bootstrap();
  }, []);

  async function bootstrap() {
    setLoading(true);
    try {
      const meRes = await fetch("/api/me");
      if (meRes.ok) {
        const meData = await meRes.json();
        setUser({ username: meData.username });
        await loadTodos();
      } else {
        setUser(null);
      }
    } catch (e) {
      setError("Failed to initialize application.");
    } finally {
      setLoading(false);
    }
  }

  async function loadTodos() {
    const res = await fetch("/api/todos");
    if (!res.ok) {
      throw new Error("Unable to load todos");
    }
    const data = await res.json();
    setTodos(data.todos || []);
  }

  async function handleLogin(event) {
    event.preventDefault();
    setError("");
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(loginForm),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || "Login failed.");
        return;
      }
      setUser({ username: data.username });
      setLoginForm({ username: "", password: "" });
      setTodos([]);
      await loadTodos();
      setInfo("Logged in successfully.");
    } catch (e) {
      setError("Network error during login.");
    }
  }

  async function handleRegister() {
    setError("");
    const username = (loginForm.username || "").trim();
    const password = (loginForm.password || "").trim();
    if (!username || !password) {
      setError("Username and password are required.");
      return;
    }

    try {
      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || "Registration failed.");
        return;
      }
      setUser({ username: data.username });
      setLoginForm({ username: "", password: "" });
      setTodos([]);
      await loadTodos();
      setInfo("Registered and logged in successfully.");
    } catch (e) {
      setError("Network error during registration.");
    }
  }

  async function handleLogout() {
    setError("");
    try {
      await fetch("/api/logout", { method: "POST" });
      setUser(null);
      setTodos([]);
      setInfo("Logged out.");
    } catch (e) {
      setError("Network error during logout.");
    }
  }

  async function handleCreateTodo(event) {
    event.preventDefault();
    const title = newTodo.trim();
    if (!title) return;
    setError("");
    try {
      const res = await fetch("/api/todos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, description: newDescription }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || "Failed to add TODO.");
        return;
      }
      setTodos((prev) => [...prev, data]);
      setNewTodo("");
      setNewDescription("");
    } catch (e) {
      setError("Network error while adding TODO.");
    }
  }

  async function toggleTodo(todo) {
    setError("");
    try {
      const res = await fetch(`/api/todos/${todo.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ done: !todo.done }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || "Failed to update TODO.");
        return;
      }
      setTodos((prev) => prev.map((t) => (t.id === data.id ? data : t)));
    } catch (e) {
      setError("Network error while updating TODO.");
    }
  }

  async function removeTodo(todoId) {
    setError("");
    try {
      const res = await fetch(`/api/todos/${todoId}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json();
        setError(data.message || "Failed to delete TODO.");
        return;
      }
      setTodos((prev) => prev.filter((todo) => todo.id !== todoId));
    } catch (e) {
      setError("Network error while deleting TODO.");
    }
  }

  if (loading) {
    return (
      <Container maxWidth="sm" sx={{ py: 6 }}>
        <Typography variant="h6">Loading...</Typography>
      </Container>
    );
  }

  return (
    <>
      <AppBar position="static">
        <Toolbar>
          <Typography variant="h6" sx={{ flexGrow: 1 }}>
            TODO List App
          </Typography>
          {user ? (
            <Stack direction="row" spacing={1} alignItems="center">
              <Typography variant="body2">{user.username}</Typography>
              <Button color="inherit" onClick={handleLogout}>
                Logout
              </Button>
            </Stack>
          ) : null}
        </Toolbar>
      </AppBar>

      <Container maxWidth="sm" sx={{ py: 4 }}>
        {!user ? (
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Login
              </Typography>
              <Box component="form" onSubmit={handleLogin}>
                <Stack spacing={2}>
                  <TextField
                    label="Username"
                    value={loginForm.username}
                    onChange={(e) =>
                      setLoginForm((prev) => ({ ...prev, username: e.target.value }))
                    }
                    required
                    fullWidth
                  />
                  <TextField
                    label="Password"
                    type="password"
                    value={loginForm.password}
                    onChange={(e) =>
                      setLoginForm((prev) => ({ ...prev, password: e.target.value }))
                    }
                    required
                    fullWidth
                  />
                  <Button type="submit" variant="contained">
                    Login
                  </Button>
                  <Button type="button" variant="outlined" onClick={handleRegister}>
                    Register
                  </Button>
                </Stack>
              </Box>
            </CardContent>
          </Card>
        ) : (
          <Stack spacing={2}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom>
                  Add TODO
                </Typography>
                <Box component="form" onSubmit={handleCreateTodo}>
                  <Stack spacing={1}>
                    <TextField
                      value={newTodo}
                      onChange={(e) => setNewTodo(e.target.value)}
                      placeholder="Enter a task"
                      fullWidth
                    />
                    <TextField
                      value={newDescription}
                      onChange={(e) => setNewDescription(e.target.value)}
                      label="Description"
                      placeholder="Add details..."
                      multiline
                      minRows={3}
                      fullWidth
                    />
                    <Box sx={{ display: "flex", justifyContent: "flex-end" }}>
                      <Button type="submit" variant="contained">
                        Add
                      </Button>
                    </Box>
                  </Stack>
                </Box>
              </CardContent>
            </Card>

            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom>
                  TODOs ({completedCount}/{todos.length} completed)
                </Typography>
                {todos.length === 0 ? (
                  <Typography color="text.secondary">No TODO items yet.</Typography>
                ) : (
                  <List>
                    {todos.map((todo) => (
                      <ListItem key={todo.id} divider>
                        <Checkbox
                          checked={Boolean(todo.done)}
                          onChange={() => toggleTodo(todo)}
                        />
                        <ListItemText
                          primary={todo.title}
                          secondary={todo.description || null}
                          secondaryTypographyProps={{
                            sx: {
                              whiteSpace: "pre-wrap",
                            },
                          }}
                          sx={{
                            textDecoration: todo.done ? "line-through" : "none",
                            color: todo.done ? "text.secondary" : "text.primary",
                          }}
                        />
                        <ListItemSecondaryAction>
                          <IconButton
                            edge="end"
                            aria-label="delete"
                            onClick={() => removeTodo(todo.id)}
                          >
                            ✕
                          </IconButton>
                        </ListItemSecondaryAction>
                      </ListItem>
                    ))}
                  </List>
                )}
              </CardContent>
            </Card>
          </Stack>
        )}
      </Container>

      <Snackbar
        open={Boolean(error)}
        autoHideDuration={3000}
        onClose={() => setError("")}
      >
        <Alert severity="error" onClose={() => setError("")} sx={{ width: "100%" }}>
          {error}
        </Alert>
      </Snackbar>

      <Snackbar
        open={Boolean(info)}
        autoHideDuration={2000}
        onClose={() => setInfo("")}
      >
        <Alert severity="success" onClose={() => setInfo("")} sx={{ width: "100%" }}>
          {info}
        </Alert>
      </Snackbar>
    </>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);

