
/* =========================================================
   GREENNEST — MAIN WEBSITE JAVASCRIPT
========================================================= */

document.addEventListener("DOMContentLoaded", () => {

    /* ================= HELPERS ================= */

    const $ = (selector, parent = document) => parent.querySelector(selector);
    const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];

    const formatPrice = (amount) =>
        `₹${Number(amount || 0).toLocaleString("en-IN")}`;

    const escapeHTML = (value) => {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    };

    async function readResponse(response) {
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.error || data.message || "Something went wrong.");
        }

        return data;
    }


    /* ================= MOBILE NAVIGATION ================= */

    const menuToggle = $("#menuToggle");
    const navLinks = $("#navLinks");

    if (menuToggle && navLinks) {
        menuToggle.addEventListener("click", () => {
            const isOpen = navLinks.classList.toggle("active");

            menuToggle.setAttribute("aria-expanded", String(isOpen));
            menuToggle.textContent = isOpen ? "×" : "☰";
        });

        $$("a", navLinks).forEach(link => {
            link.addEventListener("click", () => {
                navLinks.classList.remove("active");
                menuToggle.setAttribute("aria-expanded", "false");
                menuToggle.textContent = "☰";
            });
        });
    }


    /* ================= CART DATA ================= */

    const CART_STORAGE_KEY = "greennest_cart";

    let cart = [];

    try {
        const savedCart = JSON.parse(localStorage.getItem(CART_STORAGE_KEY) || "[]");
        cart = Array.isArray(savedCart) ? savedCart : [];
    } catch {
        cart = [];
    }

    cart = cart.filter(item =>
        item &&
        typeof item.id === "string" &&
        typeof item.name === "string" &&
        Number.isFinite(Number(item.price)) &&
        Number(item.price) >= 0 &&
        Number.isFinite(Number(item.quantity)) &&
        Number(item.quantity) > 0
    );

    cart = cart.map(item => ({
        ...item,
        price: Number(item.price),
        quantity: Math.floor(Number(item.quantity))
    }));

    function saveCart() {
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    }

    function getCartSubtotal() {
        return cart.reduce((total, item) => {
            return total + item.price * item.quantity;
        }, 0);
    }

    function getCartCount() {
        return cart.reduce((total, item) => total + item.quantity, 0);
    }



/* ================= CART ELEMENTS ================= */

const cartOverlay = $("#cartOverlay");
const cartDrawer = $("#cartDrawer");
const cartItems = $("#cartItems");
const cartCount = $("#cartCount");
const cartSubtotal = $("#cartSubtotal");
const drawerCartCount = $("#drawerCartCount");
const checkoutButton = $("#checkoutButton");

const openCartButton = $("#openCart");
const closeCartButton = $("#closeCart");
const continueShopping = $("#continueShopping");

function openCart() {
    if (!cartOverlay || !cartDrawer) return;

    cartOverlay.classList.add("active");
    cartDrawer.classList.add("active");

    cartOverlay.setAttribute("aria-hidden", "false");
    cartDrawer.setAttribute("aria-hidden", "false");

    document.body.classList.add("modal-open");
}

function closeCart() {
    if (!cartOverlay || !cartDrawer) return;

    cartOverlay.classList.remove("active");
    cartDrawer.classList.remove("active");

    cartOverlay.setAttribute("aria-hidden", "true");
    cartDrawer.setAttribute("aria-hidden", "true");

    document.body.classList.remove("modal-open");
}

openCartButton?.addEventListener("click", openCart);
closeCartButton?.addEventListener("click", closeCart);
continueShopping?.addEventListener("click", closeCart);

cartOverlay?.addEventListener("click", event => {
    if (event.target === cartOverlay) closeCart();
});


    /* ================= CART OPERATIONS ================= */

    function addToCart(item) {
        const existingItem = cart.find(cartItem => cartItem.id === item.id);

        if (existingItem) {
            existingItem.quantity += item.quantity || 1;
        } else {
            cart.push({
                id: item.id,
                name: item.name,
                price: Number(item.price),
                quantity: item.quantity || 1
            });
        }

        saveCart();
        renderCart();
    }

    function changeQuantity(id, amount) {
        const item = cart.find(cartItem => cartItem.id === id);

        if (!item) return;

        item.quantity += amount;

        if (item.quantity <= 0) {
            cart = cart.filter(cartItem => cartItem.id !== id);
        }

        saveCart();
        renderCart();
    }

    function removeFromCart(id) {
        cart = cart.filter(item => item.id !== id);
        saveCart();
        renderCart();
    }

    function renderCart() {
        if (cartCount) {
    cartCount.textContent = getCartCount();
}

if (drawerCartCount) {
    drawerCartCount.textContent = `(${getCartCount()})`;
}

if (checkoutButton) {
    checkoutButton.disabled = cart.length === 0;
}

        if (cartSubtotal) {
            cartSubtotal.textContent = formatPrice(getCartSubtotal());
        }

        if (!cartItems) return;

        cartItems.replaceChildren();

        if (cart.length === 0) {
            const emptyMessage = document.createElement("p");
            emptyMessage.className = "cart-empty";
            emptyMessage.textContent = "Your cart is empty. Let's find something green.";
            cartItems.appendChild(emptyMessage);
            return;
        }

        cart.forEach(item => {
            const row = document.createElement("article");
            row.className = "cart-item";

            const details = document.createElement("div");

            const name = document.createElement("h3");
            name.textContent = item.name;

            const price = document.createElement("small");
            price.textContent = `${formatPrice(item.price)} each`;

            const controls = document.createElement("div");
            controls.className = "cart-item-controls";

            const decrease = document.createElement("button");
            decrease.type = "button";
            decrease.textContent = "−";
            decrease.setAttribute("aria-label", `Decrease ${item.name} quantity`);

            const quantity = document.createElement("span");
            quantity.textContent = item.quantity;

            const increase = document.createElement("button");
            increase.type = "button";
            increase.textContent = "+";
            increase.setAttribute("aria-label", `Increase ${item.name} quantity`);

            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "remove-item";
            remove.textContent = "Remove";

            decrease.addEventListener("click", () => changeQuantity(item.id, -1));
            increase.addEventListener("click", () => changeQuantity(item.id, 1));
            remove.addEventListener("click", () => removeFromCart(item.id));

            controls.append(decrease, quantity, increase, remove);
            details.append(name, price, controls);

            const itemTotal = document.createElement("span");
            itemTotal.className = "cart-item-price";
            itemTotal.textContent = formatPrice(item.price * item.quantity);

            row.append(details, itemTotal);
            cartItems.appendChild(row);
        });
    }

    renderCart();


    /* ================= ADD PLANTS TO CART ================= */

    $$(".add-to-cart").forEach(button => {
        button.addEventListener("click", () => {
            const id = button.dataset.id;
            const name = button.dataset.name;
            const price = Number(button.dataset.price);

            if (!id || !name || !Number.isFinite(price) || price < 0) {
                alert("This plant could not be added. Please try again.");
                return;
            }

            addToCart({ id, name, price });

            const originalText = button.textContent;
            button.textContent = "Added ✓";

            setTimeout(() => {
                button.textContent = originalText;
            }, 1200);
        });
    });


    /* ================= CUSTOM BUNDLE BUILDER ================= */

    const bundlePlant = $("#bundlePlant");
    const bundlePot = $("#bundlePot");
    const bundleAddon = $("#bundleAddon");

    const bundleFinalPrice = $("#bundleFinalPrice");
    const bundleOriginalPrice = $("#bundleOriginalPrice");
    const addBundleButton = $("#addBundle");

    const plantPrices = {
        "snake": 299,
        "snake-plant": 299,
        "money": 199,
        "money-plant": 199,
        "aloe": 249,
        "aloe-vera": 249
    };

    const potPrices = {
        "nursery": 0,
        "nursery-grow-pot": 0,
        "terracotta": 150,
        "matte-ceramic": 250
    };

    const addonPrices = {
        "none": 0,
        "compost": 99,
        "peat-free-compost": 99,
        "brass-mister": 199
    };

    function getSelectedPrice(select, priceMap) {
        if (!select) return 0;

        const option = select.selectedOptions[0];
        if (!option) return 0;

        if (option.dataset.price !== undefined) {
            return Number(option.dataset.price) || 0;
        }

        const value = option.value.toLowerCase();
        if (priceMap[value] !== undefined) return priceMap[value];

        const text = option.textContent.toLowerCase();

        if (text.includes("terracotta")) return 150;
        if (text.includes("ceramic")) return 250;
        if (text.includes("compost")) return 99;
        if (text.includes("mister")) return 199;

        return 0;
    }

    function getPlantPrice() {
        if (!bundlePlant) return 0;

        const option = bundlePlant.selectedOptions[0];
        if (!option) return 0;

        if (option.dataset.price !== undefined) {
            return Number(option.dataset.price) || 0;
        }

        const value = option.value.toLowerCase();
        if (plantPrices[value] !== undefined) return plantPrices[value];

        const text = option.textContent.toLowerCase();

        if (text.includes("snake")) return 299;
        if (text.includes("money")) return 199;
        if (text.includes("aloe")) return 249;

        return 0;
    }

    function updateBundlePrice() {
        const originalPrice =
            getPlantPrice() +
            getSelectedPrice(bundlePot, potPrices) +
            getSelectedPrice(bundleAddon, addonPrices);

        const finalPrice = Math.round(originalPrice * 0.85);

        if (bundleOriginalPrice) {
            bundleOriginalPrice.textContent = formatPrice(originalPrice);
        }

        if (bundleFinalPrice) {
            bundleFinalPrice.textContent = formatPrice(finalPrice);
        }

        return { originalPrice, finalPrice };
    }

    [bundlePlant, bundlePot, bundleAddon].forEach(select => {
        select?.addEventListener("change", updateBundlePrice);
    });

    updateBundlePrice();

    addBundleButton?.addEventListener("click", () => {
        if (!bundlePlant || !bundlePlant.value) {
            alert("Please select a plant for your bundle.");
            return;
        }

        const plantName = bundlePlant.selectedOptions[0].textContent.trim();
        const potName = bundlePot?.selectedOptions[0]?.textContent.trim() || "Standard pot";
        const addonName = bundleAddon?.selectedOptions[0]?.textContent.trim() || "";

        const { finalPrice } = updateBundlePrice();

        const bundleName = [
            "Custom Bundle",
            plantName,
            potName,
            addonName
        ].filter(Boolean).join(" · ");

        addToCart({
            id: `bundle-${Date.now()}`,
            name: bundleName,
            price: finalPrice
        });

        openCart();
    });


    /* ================= PLANT RECOMMENDER ================= */

    const recommendButton = $("#recommendPlant");
    const recommendationResult = $("#recommendationResult");
    const recommendedName = $("#recommendedName");
    const recommendedDescription = $("#recommendedDescription");
    const addRecommended = $("#addRecommended");

    const recommendations = {
        low: {
            low: {
                name: "Snake Plant",
                description: "A hardy, low-maintenance plant that tolerates low light and infrequent watering.",
                id: "snake-plant",
                price: 299
            },
            medium: {
                name: "ZZ Plant",
                description: "A resilient choice for low-light spaces. Let its soil dry between waterings.",
                id: "zz-plant",
                price: 399
            },
            high: {
                name: "Peace Lily",
                description: "A graceful indoor plant that prefers gentle light and consistently moist soil.",
                id: "peace-lily",
                price: 349
            }
        },
        medium: {
            low: {
                name: "Snake Plant",
                description: "A forgiving plant that can handle occasional missed watering.",
                id: "snake-plant",
                price: 299
            },
            medium: {
                name: "Money Plant",
                description: "An adaptable trailing plant that grows happily in bright, indirect light.",
                id: "money-plant",
                price: 199
            },
            high: {
                name: "Peace Lily",
                description: "A lovely flowering plant for someone who can check soil moisture regularly.",
                id: "peace-lily",
                price: 349
            }
        },
        bright: {
            low: {
                name: "Aloe Vera",
                description: "A sun-loving succulent that prefers bright light and soil that dries between watering.",
                id: "aloe-vera",
                price: 249
            },
            medium: {
                name: "Areca Palm",
                description: "A tropical favourite that enjoys bright, indirect light and regular watering.",
                id: "areca-palm",
                price: 449
            },
            high: {
                name: "Monstera Deliciosa",
                description: "A statement plant that thrives with bright, indirect light and attentive care.",
                id: "monstera",
                price: 599
            }
        }
    };

    let currentRecommendation = null;

    recommendButton?.addEventListener("click", () => {
        const light = $("#lightLevel")?.value || "medium";
        const watering = $("#wateringFrequency")?.value || "medium";

        currentRecommendation =
            recommendations[light]?.[watering] ||
            recommendations.medium.medium;

        if (recommendedName) {
            recommendedName.textContent = currentRecommendation.name;
        }

        if (recommendedDescription) {
            recommendedDescription.textContent = currentRecommendation.description;
        }

        if (recommendationResult) {
            recommendationResult.hidden = false;
        }
    });

    addRecommended?.addEventListener("click", () => {
        if (!currentRecommendation) return;

        addToCart({
            id: currentRecommendation.id,
            name: currentRecommendation.name,
            price: currentRecommendation.price
        });

        openCart();
    });


    /* ================= WORKSHOP BOOKING ================= */

    $$(".workshop-book").forEach(button => {
        button.addEventListener("click", () => {
            const name = button.dataset.name || "GreenNest Workshop";
            const price = Number(button.dataset.price || 0);
            const id = button.dataset.id || `workshop-${name.toLowerCase().replace(/\W+/g, "-")}`;

            addToCart({
                id,
                name,
                price
            });

            openCart();
        });
    });


    /* ================= WORKSHOP CALENDAR ================= */

    const calendarGrid = $("#calendarGrid");
    const calendarMonth = $("#calendarMonth");
    const calendarNote = $("#calendarNote");

    const previousMonthButton = $("#prevMonth");
    const nextMonthButton = $("#nextMonth");

    let calendarDate = new Date();
    calendarDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth(), 1);

    const workshopDates = [
        // Add workshop dates here using YYYY-MM-DD format.
        // Example: "2026-12-12"
    ];

    function renderCalendar() {
        if (!calendarGrid) return;

        const year = calendarDate.getFullYear();
        const month = calendarDate.getMonth();

        const monthName = calendarDate.toLocaleDateString("en-IN", {
            month: "long",
            year: "numeric"
        });

        if (calendarMonth) {
            calendarMonth.textContent = monthName;
        }

        calendarGrid.replaceChildren();

        const dayLabels = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

        dayLabels.forEach(day => {
            const element = document.createElement("div");
            element.className = "calendar-day";
            element.textContent = day;
            calendarGrid.appendChild(element);
        });

        const firstDay = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();

        for (let i = 0; i < firstDay; i++) {
            const blank = document.createElement("div");
            blank.className = "calendar-date empty";
            calendarGrid.appendChild(blank);
        }

        const today = new Date();

        for (let day = 1; day <= daysInMonth; day++) {
            const cell = document.createElement("div");
            cell.className = "calendar-date";
            cell.textContent = day;

            const dateKey = [
                year,
                String(month + 1).padStart(2, "0"),
                String(day).padStart(2, "0")
            ].join("-");

            if (workshopDates.includes(dateKey)) {
                cell.classList.add("has-event");
                cell.title = "Workshop scheduled";
            }

            if (
                today.getFullYear() === year &&
                today.getMonth() === month &&
                today.getDate() === day
            ) {
                cell.classList.add("today");
            }

            calendarGrid.appendChild(cell);
        }

        if (calendarNote) {
            calendarNote.textContent = workshopDates.some(date => date.startsWith(
                `${year}-${String(month + 1).padStart(2, "0")}`
            ))
                ? "Terracotta dots indicate scheduled workshop dates."
                : "Check the workshop list for upcoming sessions.";
        }
    }

    previousMonthButton?.addEventListener("click", () => {
        calendarDate.setMonth(calendarDate.getMonth() - 1);
        renderCalendar();
    });

    nextMonthButton?.addEventListener("click", () => {
        calendarDate.setMonth(calendarDate.getMonth() + 1);
        renderCalendar();
    });

    renderCalendar();


    /* ================= MODAL HELPERS ================= */

    function openModal(modal) {
        if (!modal) return;

        modal.classList.add("active");
        modal.setAttribute("aria-hidden", "false");
        document.body.classList.add("modal-open");
    }

    function closeModal(modal) {
        if (!modal) return;

        modal.classList.remove("active");
        modal.setAttribute("aria-hidden", "true");

        const anotherModalOpen = $$(".modal-overlay.active, .admin-modal-overlay.active").length > 0;

        if (!anotherModalOpen && !cartOverlay?.classList.contains("active")) {
            document.body.classList.remove("modal-open");
        }
    }

    $$(".modal-overlay").forEach(modal => {
        modal.addEventListener("click", event => {
            if (event.target === modal) closeModal(modal);
        });

        $$(".modal-close, .close-modal", modal).forEach(button => {
            button.addEventListener("click", () => closeModal(modal));
        });
    });

    document.addEventListener("keydown", event => {
        if (event.key !== "Escape") return;

        $$(".modal-overlay.active").forEach(closeModal);
        closeCart();
    });


    /* ================= CHECKOUT ================= */

    const checkoutModal = $("#checkoutModal");
    const checkoutSummary = $("#checkoutSummary");

    const checkoutSubtotal = $("#checkoutSubtotal");
    const checkoutDiscount = $("#checkoutDiscount");
    const placeOrderButton = $("#placeOrder");

    const successModal = $("#successModal");
    const generatedOrderNumber = $("#generatedOrderNumber");
    const copyOrderNumberButton = $("#copyOrderNumber");
    const goToTrackingButton = $("#goToTracking");

    function renderCheckout() {
        if (!checkoutSummary) return;

        checkoutSummary.replaceChildren();

        cart.forEach(item => {
            const line = document.createElement("div");
            line.className = "checkout-summary-item";

            const itemName = document.createElement("span");
            itemName.textContent = `${item.name} × ${item.quantity}`;

            const itemPrice = document.createElement("strong");
            itemPrice.textContent = formatPrice(item.price * item.quantity);

            line.append(itemName, itemPrice);
            checkoutSummary.appendChild(line);
        });

        const subtotal = getCartSubtotal();

        if (checkoutSubtotal) {
            checkoutSubtotal.textContent = formatPrice(subtotal);
        }

        if (checkoutDiscount) {
            checkoutDiscount.textContent = `−${formatPrice(subtotal)}`;
        }
    }

    checkoutButton?.addEventListener("click", () => {
        if (cart.length === 0) {
            alert("Your cart is empty.");
            return;
        }

        renderCheckout();
        closeCart();
        openModal(checkoutModal);
    });

    placeOrderButton?.addEventListener("click", async () => {
        if (cart.length === 0) {
            alert("Your cart is empty.");
            closeModal(checkoutModal);
            return;
        }

        const originalText = placeOrderButton.textContent;
        placeOrderButton.disabled = true;
        placeOrderButton.textContent = "Placing Order...";

        const subtotal = getCartSubtotal();

        try {
            const response = await fetch("/api/orders", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    items: cart.map(item => ({
                        id: item.id,
                        name: item.name,
                        price: item.price,
                        quantity: item.quantity
                    })),
                    subtotal,
                    discount: subtotal,
                    total: 0
                })
            });

            const data = await readResponse(response);

            if (!data.order_number) {
                throw new Error("The server did not return an order number.");
            }

            cart = [];
            saveCart();
            renderCart();

            if (generatedOrderNumber) {
                generatedOrderNumber.textContent = data.order_number;
            }

            closeModal(checkoutModal);
            openModal(successModal);

        } catch (error) {
            alert(error.message || "Unable to place your order. Please try again.");
        } finally {
            placeOrderButton.disabled = false;
            placeOrderButton.textContent = originalText;
        }
    });


    /* ================= COPY ORDER NUMBER ================= */

    copyOrderNumberButton?.addEventListener("click", async () => {
        const orderNumber = generatedOrderNumber?.textContent.trim();

        if (!orderNumber) return;

        try {
            await navigator.clipboard.writeText(orderNumber);
            copyOrderNumberButton.textContent = "Copied ✓";
        } catch {
            const temporaryInput = document.createElement("textarea");
            temporaryInput.value = orderNumber;
            document.body.appendChild(temporaryInput);
            temporaryInput.select();
            document.execCommand("copy");
            temporaryInput.remove();

            copyOrderNumberButton.textContent = "Copied ✓";
        }

        setTimeout(() => {
            copyOrderNumberButton.textContent = "Copy";
        }, 1500);
    });


    /* ================= GO TO TRACKING ================= */

    goToTrackingButton?.addEventListener("click", () => {
        const orderNumber = generatedOrderNumber?.textContent.trim();

        closeModal(successModal);

        const trackingInput = $("#trackingNumber");

        if (trackingInput && orderNumber) {
            trackingInput.value = orderNumber;
        }

        $("#tracking")?.scrollIntoView({ behavior: "smooth" });

        if (orderNumber) {
            setTimeout(() => trackOrder(orderNumber), 400);
        }
    });


    /* ================= ORDER TRACKING ================= */

    const trackingInput = $("#trackingNumber");
    const trackOrderButton = $("#trackOrder");
    const trackingResult = $("#trackingResult");

    function renderTracking(data) {
        if (!trackingResult) return;

        const status = String(data.status || "Packaging").toLowerCase();

        const stages = ["packaging", "shipping", "delivered"];
        const currentStage = stages.indexOf(status);

        const displayStatus = status.charAt(0).toUpperCase() + status.slice(1);

        const itemsHTML = Array.isArray(data.items)
            ? data.items.map(item =>
                `<li>${escapeHTML(item.name)} × ${Number(item.quantity) || 1}</li>`
            ).join("")
            : "";

        trackingResult.innerHTML = `
            <h3>Order ${escapeHTML(data.order_number || "")}</h3>
            <p>Current status: <strong>${escapeHTML(displayStatus)}</strong></p>
            ${itemsHTML ? `<ul class="tracking-items">${itemsHTML}</ul>` : ""}
            <div class="tracking-timeline">
                ${stages.map((stage, index) => `
                    <div class="tracking-step ${index <= currentStage ? "completed" : ""}">
                        ${stage.charAt(0).toUpperCase() + stage.slice(1)}
                    </div>
                `).join("")}
            </div>
        `;

        trackingResult.hidden = false;
    }

    async function trackOrder(orderNumber) {
        if (!orderNumber) {
            if (trackingResult) {
                trackingResult.hidden = false;
                trackingResult.textContent = "Please enter an order number.";
            }
            return;
        }

        if (trackingResult) {
            trackingResult.hidden = false;
            trackingResult.textContent = "Looking up your order...";
        }

        try {
            const response = await fetch(
                `/api/orders/${encodeURIComponent(orderNumber)}`
            );

            const data = await readResponse(response);
            renderTracking(data);

        } catch (error) {
            if (trackingResult) {
                trackingResult.hidden = false;
                trackingResult.textContent = error.message || "Order not found.";
            }
        }
    }

    trackOrderButton?.addEventListener("click", () => {
        trackOrder(trackingInput?.value.trim());
    });

    trackingInput?.addEventListener("keydown", event => {
        if (event.key === "Enter") {
            event.preventDefault();
            trackOrder(trackingInput.value.trim());
        }
    });


    /* ================= PLANT DOCTOR MODAL ================= */

    const doctorModal = $("#doctorModal");
    const openDoctorButton = $("#openDoctor");
    const doctorForm = $("#doctorForm");

    const plantImage = $("#plantImage");
    const imagePreviewContainer = $("#imagePreviewContainer");
    const imagePreview = $("#imagePreview");
    const removeImageButton = $("#removeImage");
    const doctorMessage = $("#doctorMessage");

    openDoctorButton?.addEventListener("click", () => {
        openModal(doctorModal);
    });

    plantImage?.addEventListener("change", () => {
        const file = plantImage.files?.[0];

        if (!file) {
            if (imagePreviewContainer) imagePreviewContainer.hidden = true;
            return;
        }

        if (!file.type.startsWith("image/")) {
            alert("Please select an image file.");
            plantImage.value = "";
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            alert("Please select an image smaller than 5 MB.");
            plantImage.value = "";
            return;
        }

        const reader = new FileReader();

        reader.onload = event => {
            if (imagePreview) imagePreview.src = event.target.result;
            if (imagePreviewContainer) imagePreviewContainer.hidden = false;
        };

        reader.readAsDataURL(file);
    });

    removeImageButton?.addEventListener("click", () => {
        if (plantImage) plantImage.value = "";
        if (imagePreview) imagePreview.removeAttribute("src");
        if (imagePreviewContainer) imagePreviewContainer.hidden = true;
    });

    doctorForm?.addEventListener("submit", async event => {
        event.preventDefault();

        if (doctorMessage) {
            doctorMessage.textContent = "Submitting your report...";
        }

        const submitButton = $('button[type="submit"]', doctorForm);
        const originalText = submitButton?.textContent;

        if (submitButton) {
            submitButton.disabled = true;
            submitButton.textContent = "Submitting...";
        }

        try {
            const formData = new FormData(doctorForm);

            const response = await fetch("/api/plant-doctor", {
                method: "POST",
                body: formData
            });

            const data = await readResponse(response);

            if (doctorMessage) {
                doctorMessage.textContent =
                    data.message || "Your report has been submitted successfully.";
            }

            doctorForm.reset();

            if (imagePreview) imagePreview.removeAttribute("src");
            if (imagePreviewContainer) imagePreviewContainer.hidden = true;

        } catch (error) {
            if (doctorMessage) {
                doctorMessage.textContent = error.message || "Could not submit your report.";
            }
        } finally {
            if (submitButton) {
                submitButton.disabled = false;
                submitButton.textContent = originalText;
            }
        }
    });


    /* ================= ACCESSIBILITY: MODAL STATE ================= */

    // Keep the page scroll locked whenever a drawer or modal is open.
    const modalObserver = new MutationObserver(() => {
        const isOpen =
            Boolean(cartOverlay?.classList.contains("active")) ||
            $$(".modal-overlay.active").length > 0;

        document.body.classList.toggle("modal-open", isOpen);
    });

    [cartOverlay, ...$$(".modal-overlay")].filter(Boolean).forEach(element => {
        modalObserver.observe(element, {
            attributes: true,
            attributeFilter: ["class"]
        });
    });

});
