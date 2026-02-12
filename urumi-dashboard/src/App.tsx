import { Container, AppBar, Toolbar, Typography, Box } from "@mui/material";
import StoreListPage from "./pages/StoreListPage";

export default function App() {
  return (
    <Box sx={{ minHeight: "100vh" }}>
      <AppBar position="sticky">
        <Toolbar>
          <Typography variant="h6" sx={{ fontWeight: 700 }}>
            Urumi — Store Provisioning Dashboard
          </Typography>
        </Toolbar>
      </AppBar>

      <Container maxWidth="lg" sx={{ py: 3 }}>
        <StoreListPage />
      </Container>
    </Box>
  );
}
