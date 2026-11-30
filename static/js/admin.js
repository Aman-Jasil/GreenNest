
/* =========================================================
   GREENNEST — ADMIN PANEL JAVASCRIPT
========================================================= */

document.addEventListener("DOMContentLoaded", () => {

    /* ================= HELPERS ================= */

    const $ = selector => document.querySelector(selector);

    const formatPrice = amount =>
        `₹${Number(amount || 0).toLocaleString("en-IN")}`;

    const escapeHTML = value =>
        String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);

    async function apiRequest(url, options = {}) {
        const response = await fetch(url, {
            credentials: "same-origin",
            ...options,
            headers: {
                ...(options.headers || {})
            }
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.error || data.message || "Request failed.");
        }

        return data;
    }


    /* ================= ELEMENTS ================= */

    const loginSection = $("#loginSection");
    const dashboardSection = $("#dashboardSection");

    const loginForm = $("#adminLoginForm");
    const usernameInput = $("#adminUsername");
    const passwordInput = $("#adminPassword");
    const loginButton = $("#loginButton");
    const loginMessage = $("#loginMessage");

    const refreshButton = $("#refreshOrders");
    const logoutButton = $("#logoutButton");

    const ordersTableBody = $("#ordersTableBody");
    const dashboardMessage = $("#dashboardMessage");

    const totalOrders = $("#totalOrders");
    const packagingOrders = $("#packagingOrders");
    const shippingOrders = $("#shippingOrders");
    const deliveredOrders = $("#deliveredOrders");

    const displayedOrderCount = $("#displayedOrderCount");

    const deleteModal = $("#deleteModal");
    const deleteOrderNumber = $("#deleteOrderNumber");
    const cancelDeleteButton = $("#cancelDelete");
    const confirmDeleteButton = $("#confirmDelete");


    /* ================= VIEW MANAGEMENT ================= */

    function showLogin() {
        if (loginSection) loginSection.hidden = false;
        if (dashboardSection) dashboardSection.hidden = true;
    }

    function showDashboard() {
        if (loginSection) loginSection.hidden = true;
        if (dashboardSection) dashboardSection.hidden = false;
    }


    /* ================= LOGIN ================= */

    loginForm?.addEventListener("submit", async event => {
        event.preventDefault();

        if (loginMessage) loginMessage.textContent = "";

        const username = usernameInput?.value.trim();
        const password = passwordInput?.value;

        if (!username || !password) {
            if (loginMessage) {
                loginMessage.textContent = "Please enter both username and password.";
            }
            return;
        }

        const originalText = loginButton?.textContent;

        if (loginButton) {
            loginButton.disabled = true;
            loginButton.textContent = "Signing In...";
        }

        try {
            const data = await apiRequest("/api/admin/login", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ username, password })
            });

            if (!data.success) {
                throw new Error(data.error || "Login failed.");
            }

            passwordInput.value = "";
            showDashboard();
            await loadOrders();

        } catch (error) {
            if (loginMessage) {
                loginMessage.textContent = error.message || "Invalid login credentials.";
            }
        } finally {
            if (loginButton) {
                loginButton.disabled = false;
                loginButton.textContent = originalText;
            }
        }
    });


    /* ================= ORDER STATUS ================= */

    function normalizeStatus(status) {
        const value = String(status || "Packaging").toLowerCase();

        if (value === "delivered") return "delivered";
        if (value === "shipping") return "shipping";

        return "packaging";
    }

    function getStatusLabel(status) {
        const normalized = normalizeStatus(status);

        return normalized.charAt(0).toUpperCase() + normalized.slice(1);
    }

    function getStatusClass(status) {
        return `status-${normalizeStatus(status)}`;
    }


    /* ================= ORDER ITEMS ================= */

    function formatOrderItems(items) {
        if (!Array.isArray(items) || items.length === 0) {
            return "No item details";
        }

        return items.map(item => {
            const name = escapeHTML(item.name || "Item");
            const quantity = Math.max(1, Number(item.quantity) || 1);

            return `${name} × ${quantity}`;
        }).join("<br>");
    }


    /* ================= ORDER TABLE ================= */

    function renderOrders(orders) {
        if (!ordersTableBody) return;

        ordersTableBody.replaceChildren();

        if (!Array.isArray(orders) || orders.length === 0) {
            const row = document.createElement("tr");
            const cell = document.createElement("td");

            cell.colSpan = 8;
            cell.className = "table-message";
            cell.textContent = "No orders have been placed yet.";

            row.appendChild(cell);
            ordersTableBody.appendChild(row);

            updateStatistics([]);
            return;
        }

        const sortedOrders = [...orders].sort((a, b) => {
            return new Date(b.created_at || 0) - new Date(a.created_at || 0);
        });

        sortedOrders.forEach(order => {
            const row = document.createElement("tr");

            const orderNumber = escapeHTML(order.order_number);
            const status = normalizeStatus(order.status);

            const date = order.created_at
                ? new Date(order.created_at).toLocaleString("en-IN", {
                    dateStyle: "medium",
                    timeStyle: "short"
                })
                : "Unavailable";

            const itemsCell = document.createElement("td");
            itemsCell.className = "order-items";
            itemsCell.innerHTML = formatOrderItems(order.items);

            const cells = [
                {
                    className: "order-id",
                    text: orderNumber
                },
                null,
                {
                    className: "order-price",
                    text: formatPrice(order.subtotal)
                },
                {
                    className: "order-price",
                    text: formatPrice(order.discount)
                },
                {
                    className: "order-price",
                    text: formatPrice(order.total)
                },
                {
                    className: "order-date",
                    text: date
                }
            ];

            cells.forEach((cellData, index) => {
                if (index === 1) {
                    row.appendChild(itemsCell);
                    return;
                }

                const cell = document.createElement("td");
                cell.className = cellData.className;
                cell.textContent = cellData.text;
                row.appendChild(cell);
            });

            const statusCell = document.createElement("td");
            const statusBadge = document.createElement("span");

            statusBadge.className = `order-status status-${status}`;
            statusBadge.textContent = getStatusLabel(status);

            statusCell.appendChild(statusBadge);
            row.appendChild(statusCell);

            const actionCell = document.createElement("td");
            const deleteButton = document.createElement("button");

            deleteButton.type = "button";
            deleteButton.className = "delete-order";
            deleteButton.textContent = "Delete";
            deleteButton.dataset.orderNumber = order.order_number;

            deleteButton.addEventListener("click", () => {
                openDeleteModal(order.order_number);
            });

            actionCell.appendChild(deleteButton);
            row.appendChild(actionCell);

            ordersTableBody.appendChild(row);
        });

        if (displayedOrderCount) {
            displayedOrderCount.textContent =
                `${orders.length} RECORD${orders.length === 1 ? "" : "S"}`;
        }

        updateStatistics(orders);
    }


    /* ================= DASHBOARD STATISTICS ================= */

    function updateStatistics(orders) {
        const stats = {
            packaging: 0,
            shipping: 0,
            delivered: 0
        };

        orders.forEach(order => {
            stats[normalizeStatus(order.status)]++;
        });

        if (totalOrders) totalOrders.textContent = orders.length;
        if (packagingOrders) packagingOrders.textContent = stats.packaging;
        if (shippingOrders) shippingOrders.textContent = stats.shipping;
        if (deliveredOrders) deliveredOrders.textContent = stats.delivered;

        if (displayedOrderCount) {
            displayedOrderCount.textContent =
                `${orders.length} RECORD${orders.length === 1 ? "" : "S"}`;
        }
    }


    /* ================= LOAD ORDERS ================= */

    async function loadOrders() {
        if (dashboardMessage) {
            dashboardMessage.textContent = "Loading orders...";
        }

        if (refreshButton) {
            refreshButton.disabled = true;
        }

        try {
            const data = await apiRequest("/api/admin/orders");

            renderOrders(data.orders || []);

            if (dashboardMessage) {
                dashboardMessage.textContent =
                    `Last refreshed: ${new Date().toLocaleTimeString("en-IN")}`;
            }

        } catch (error) {
            if (dashboardMessage) {
                dashboardMessage.textContent = error.message;
            }

            if (error.message.toLowerCase().includes("unauthorized")) {
                showLogin();
            }

        } finally {
            if (refreshButton) {
                refreshButton.disabled = false;
            }
        }
    }

    refreshButton?.addEventListener("click", loadOrders);


    /* ================= DELETE MODAL ================= */

    let selectedOrderNumber = null;

    function openDeleteModal(orderNumber) {
        selectedOrderNumber = orderNumber;

        if (deleteOrderNumber) {
            deleteOrderNumber.textContent = orderNumber;
        }

        if (deleteModal) {
            deleteModal.classList.add("active");
            deleteModal.setAttribute("aria-hidden", "false");
        }
    }

    function closeDeleteModal() {
        if (deleteModal) {
            deleteModal.classList.remove("active");
            deleteModal.setAttribute("aria-hidden", "true");
        }

        selectedOrderNumber = null;
    }

    cancelDeleteButton?.addEventListener("click", closeDeleteModal);

    deleteModal?.addEventListener("click", event => {
        if (event.target === deleteModal) {
            closeDeleteModal();
        }
    });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            closeDeleteModal();
        }
    });


    /* ================= CONFIRM DELETE ================= */

    confirmDeleteButton?.addEventListener("click", async () => {
        if (!selectedOrderNumber) return;

        const orderNumber = selectedOrderNumber;
        const originalText = confirmDeleteButton.textContent;

        confirmDeleteButton.disabled = true;
        confirmDeleteButton.textContent = "Deleting...";

        try {
            await apiRequest(
                `/api/admin/orders/${encodeURIComponent(orderNumber)}`,
                { method: "DELETE" }
            );

            closeDeleteModal();

            if (dashboardMessage) {
                dashboardMessage.textContent = `Order ${orderNumber} deleted successfully.`;
            }

            await loadOrders();

        } catch (error) {
            if (dashboardMessage) {
                dashboardMessage.textContent = error.message || "Could not delete the order.";
            }
        } finally {
            confirmDeleteButton.disabled = false;
            confirmDeleteButton.textContent = originalText;
        }
    });


    /* ================= LOGOUT ================= */

    logoutButton?.addEventListener("click", async () => {
        const originalText = logoutButton.textContent;

        logoutButton.disabled = true;
        logoutButton.textContent = "Logging Out...";

        try {
            await apiRequest("/api/admin/logout", {
                method: "POST"
            });

            showLogin();

            if (loginMessage) loginMessage.textContent = "";
            if (loginForm) loginForm.reset();

            if (ordersTableBody) {
                ordersTableBody.replaceChildren();

                const row = document.createElement("tr");
                const cell = document.createElement("td");

                cell.colSpan = 8;
                cell.className = "table-message";
                cell.textContent = "Log in to view orders.";

                row.appendChild(cell);
                ordersTableBody.appendChild(row);
            }

        } catch (error) {
            if (dashboardMessage) {
                dashboardMessage.textContent = error.message || "Logout failed.";
            }
        } finally {
            logoutButton.disabled = false;
            logoutButton.textContent = originalText;
        }
    });


    /* ================= INITIAL SESSION CHECK ================= */

    async function checkAdminSession() {
        try {
            const data = await apiRequest("/api/admin/orders");

            showDashboard();
            renderOrders(data.orders || []);

            if (dashboardMessage) {
                dashboardMessage.textContent = "Session restored successfully.";
            }

        } catch {
            showLogin();
        }
    }

    showLogin();
    checkAdminSession();

});
