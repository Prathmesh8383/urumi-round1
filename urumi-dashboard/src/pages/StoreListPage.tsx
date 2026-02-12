import { useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Drawer,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import RefreshIcon from "@mui/icons-material/Refresh";
import DeleteIcon from "@mui/icons-material/Delete";
import AddIcon from "@mui/icons-material/Add";
import LaunchIcon from "@mui/icons-material/Launch";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { enqueueSnackbar } from "notistack";

import { createStore, deleteStore, listStores } from "../lib/storeApi";
import { API_BASE_URL, getErrorMessage } from "../lib/api";
import type { CreateStoreInput, Store } from "../lib/types";

function statusChipColor(
  status: Store["status"]
): "default" | "success" | "warning" | "error" {
  switch (status) {
    case "READY":
      return "success";
    case "CREATING":
    case "DELETING":
      return "warning";
    case "FAILED":
      return "error";
    default:
      return "default";
  }
}

function isDnsSafeName(name: string): boolean {
  return /^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/.test(name) && name.length <= 63;
}

export default function StoreListPage() {
  const qc = useQueryClient();

  const [createOpen, setCreateOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);

  const [form, setForm] = useState<CreateStoreInput>({
    name: "",
    plan: "starter",
  });

  const nameValid = isDnsSafeName(form.name.trim());

  const storesQ = useQuery<Store[]>({
    queryKey: ["stores"],
    queryFn: listStores,
    retry: 0,
    refetchInterval: 5000,
  });

  const createM = useMutation({
    mutationFn: createStore,
    onSuccess: async () => {
      enqueueSnackbar("Store creation started", { variant: "success" });
      setCreateOpen(false);
      setForm({ name: "", plan: "starter" });
      await qc.invalidateQueries({ queryKey: ["stores"] });
    },
    onError: (e) => enqueueSnackbar(getErrorMessage(e), { variant: "error" }),
  });

  const deleteM = useMutation({
    mutationFn: deleteStore,
    onSuccess: async () => {
      enqueueSnackbar("Delete triggered", { variant: "success" });
      await qc.invalidateQueries({ queryKey: ["stores"] });
      setDetailsOpen(false);
    },
    onError: (e) => enqueueSnackbar(getErrorMessage(e), { variant: "error" }),
  });

  // Details are derived from list (because backend has no GET /stores/:id)
  const details: Store | undefined = useMemo(() => {
    if (!selected) return undefined;
    return (storesQ.data || []).find((s) => s.name === selected);
  }, [selected, storesQ.data]);

  const rows = useMemo(() => storesQ.data || [], [storesQ.data]);

  const openDetails = (name: string) => {
    setSelected(name);
    setDetailsOpen(true);
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      enqueueSnackbar("Copied", { variant: "info" });
    } catch {
      enqueueSnackbar("Copy failed", { variant: "error" });
    }
  };

  return (
    <Stack spacing={2}>
      <Stack direction="row" alignItems="center" justifyContent="space-between">
        <Typography variant="h5" sx={{ fontWeight: 700 }}>
          Stores
        </Typography>

        <Stack direction="row" spacing={1} alignItems="center">
          <Tooltip title="Refresh">
            <IconButton
              onClick={() => storesQ.refetch()}
              disabled={storesQ.isFetching}
            >
              <RefreshIcon />
            </IconButton>
          </Tooltip>

          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => setCreateOpen(true)}
          >
            Create Store
          </Button>
        </Stack>
      </Stack>

      {storesQ.isError ? (
        <Alert severity="error">
          <div>
            <b>API error:</b> {getErrorMessage(storesQ.error)}
          </div>
          <div style={{ marginTop: 6 }}>
            <b>Using API:</b> <code>{API_BASE_URL}</code>
          </div>
        </Alert>
      ) : null}

      <Paper variant="outlined">
        <Table>
          <TableHead>
            <TableRow>
              <TableCell sx={{ fontWeight: 700 }}>Name</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Namespace</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Status</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Created</TableCell>
              <TableCell sx={{ fontWeight: 700 }} align="right">
                Actions
              </TableCell>
            </TableRow>
          </TableHead>

          <TableBody>
            {storesQ.isLoading ? (
              <TableRow>
                <TableCell colSpan={5}>
                  <Stack direction="row" alignItems="center" spacing={2} sx={{ py: 2 }}>
                    <CircularProgress size={22} />
                    <Typography>Loading stores…</Typography>
                  </Stack>
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5}>
                  <Typography sx={{ py: 2 }} color="text.secondary">
                    No stores yet. Click “Create Store”.
                  </Typography>
                </TableCell>
              </TableRow>
            ) : (
              rows.map((s) => (
                <TableRow
                  key={s.name}
                  hover
                  sx={{ cursor: "pointer" }}
                  onClick={() => openDetails(s.name)}
                >
                  <TableCell>{s.name}</TableCell>

                  <TableCell>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Typography>{s.namespace}</Typography>
                      <Tooltip title="Copy namespace">
                        <IconButton
                          size="small"
                          onClick={(e) => {
                            e.stopPropagation();
                            copy(s.namespace);
                          }}
                        >
                          <ContentCopyIcon fontSize="inherit" />
                        </IconButton>
                      </Tooltip>
                    </Stack>
                  </TableCell>

                  <TableCell>
                    <Chip size="small" label={s.status} color={statusChipColor(s.status)} />
                  </TableCell>

                  <TableCell>
                    {s.createdAt ? new Date(s.createdAt).toLocaleString() : "-"}
                  </TableCell>

                  <TableCell align="right">
                    <Stack direction="row" spacing={1} justifyContent="flex-end">
                      {s.url ? (
                        <Tooltip title="Open WooCommerce">
                          <IconButton
                            onClick={(e) => {
                              e.stopPropagation();
                              window.open(s.url!, "_blank");
                            }}
                          >
                            <LaunchIcon />
                          </IconButton>
                        </Tooltip>
                      ) : null}

                      <Tooltip title="Delete">
                        <span>
                          <IconButton
                            onClick={(e) => {
                              e.stopPropagation();
                              const ok = confirm(`Delete store "${s.name}"?`);
                              if (ok) deleteM.mutate(s.name);
                            }}
                            disabled={deleteM.isPending || s.status === "DELETING"}
                          >
                            <DeleteIcon />
                          </IconButton>
                        </span>
                      </Tooltip>
                    </Stack>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Paper>

      {/* Create dialog */}
      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Create Store</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField
              label="Store id (dns-safe)"
              placeholder="urumi-ab12cd"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              error={form.name.length > 0 && !nameValid}
              helperText={
                form.name.length === 0
                  ? "Use lowercase letters, numbers, and hyphens (max 63)."
                  : nameValid
                    ? "Looks good."
                    : "Invalid. Example: urumi-abc123"
              }
            />

            <TextField
              select
              label="Plan"
              value={form.plan}
              onChange={(e) =>
                setForm((p) => ({ ...p, plan: e.target.value as CreateStoreInput["plan"] }))
              }
              helperText="Used for quota/limits tier (backend may ignore if not needed)"
            >
              <MenuItem value="starter">starter</MenuItem>
              <MenuItem value="pro">pro</MenuItem>
            </TextField>

            <Typography variant="body2" color="text.secondary">
              This dashboard calls <code>POST /stores</code> and then polls <code>GET /stores</code>.
            </Typography>
          </Stack>
        </DialogContent>

        <DialogActions>
          <Button onClick={() => setCreateOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={!nameValid || createM.isPending}
            onClick={() => createM.mutate({ name: form.name.trim(), plan: form.plan })}
            startIcon={createM.isPending ? <CircularProgress size={16} /> : null}
          >
            Create
          </Button>
        </DialogActions>
      </Dialog>

      {/* Details drawer */}
      <Drawer anchor="right" open={detailsOpen} onClose={() => setDetailsOpen(false)}>
        <Box sx={{ width: 420, p: 2 }}>
          <Stack spacing={1}>
            <Typography variant="h6" sx={{ fontWeight: 700 }}>
              Store Details
            </Typography>

            {!selected ? (
              <Typography color="text.secondary">Select a store.</Typography>
            ) : !details ? (
              <Typography color="text.secondary">
                No data found for <b>{selected}</b>.
              </Typography>
            ) : (
              <Stack spacing={1.5}>
                <Stack direction="row" spacing={1} alignItems="center">
                  <Typography sx={{ fontWeight: 700 }}>{details.name}</Typography>
                  <Chip
                    size="small"
                    label={details.status}
                    color={statusChipColor(details.status)}
                  />
                </Stack>

                <Typography variant="body2">
                  <b>Namespace:</b> {details.namespace}{" "}
                  <IconButton size="small" onClick={() => copy(details.namespace)}>
                    <ContentCopyIcon fontSize="inherit" />
                  </IconButton>
                </Typography>

                <Typography variant="body2">
                  <b>Created:</b>{" "}
                  {details.createdAt ? new Date(details.createdAt).toLocaleString() : "-"}
                </Typography>

                {details.url ? (
                  <Button
                    variant="outlined"
                    startIcon={<LaunchIcon />}
                    onClick={() => window.open(details.url!, "_blank")}
                  >
                    Open WooCommerce
                  </Button>
                ) : null}

                {details.message ? (
                  <Typography variant="body2" color="text.secondary">
                    <b>Last error:</b> {details.message}
                  </Typography>
                ) : null}

                <Paper variant="outlined" sx={{ p: 1.5 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                    Production story (quick)
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    We don’t rely on <code>helm --wait</code> for UX. The UI polls the orchestrator and
                    shows readiness transitions clearly.
                  </Typography>
                </Paper>

                <Button
                  color="error"
                  variant="contained"
                  startIcon={deleteM.isPending ? <CircularProgress size={16} /> : <DeleteIcon />}
                  disabled={deleteM.isPending}
                  onClick={() => {
                    const ok = confirm(`Delete store "${details.name}"?`);
                    if (ok) deleteM.mutate(details.name);
                  }}
                >
                  Delete Store
                </Button>
              </Stack>
            )}
          </Stack>
        </Box>
      </Drawer>
    </Stack>
  );
}
