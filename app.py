
import os
import json
import uuid
import sqlite3
import secrets
from datetime import datetime, timezone
from functools import wraps

from flask import (
    Flask,
    render_template,
    request,
    jsonify,
    session
)
from werkzeug.utils import secure_filename


# =========================================================
# CONFIGURATION
# =========================================================

app = Flask(__name__, template_folder=".")

app.secret_key = os.environ.get(
    "GREENNEST_SECRET_KEY",
    secrets.token_hex(32)
)

app.config["MAX_CONTENT_LENGTH"] = 6 * 1024 * 1024

BASE_DIR = os.path.abspath(os.path.dirname(__file__))
DATABASE = os.path.join(BASE_DIR, "greennest.db")

UPLOAD_FOLDER = os.path.join(
    BASE_DIR, "static", "uploads"
)

os.makedirs(UPLOAD_FOLDER, exist_ok=True)

ALLOWED_EXTENSIONS = {"png", "jpg", "jpeg", "webp"}

ADMIN_USERNAME = os.environ.get("GREENNEST_ADMIN_USERNAME", "admin")
ADMIN_PASSWORD = os.environ.get("GREENNEST_ADMIN_PASSWORD", "greennest123")


# =========================================================
# DATABASE
# =========================================================

def get_db():
    connection = sqlite3.connect(DATABASE)
    connection.row_factory = sqlite3.Row
    return connection


def init_db():
    with get_db() as db:

        db.execute("""
            CREATE TABLE IF NOT EXISTS orders (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                order_number TEXT UNIQUE NOT NULL,
                items TEXT NOT NULL,
                subtotal REAL NOT NULL,
                discount REAL NOT NULL,
                total REAL NOT NULL,
                created_at TEXT NOT NULL
            )
        """)

        db.execute("""
            CREATE TABLE IF NOT EXISTS doctor_reports (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                order_number TEXT,
                issue_type TEXT NOT NULL,
                notes TEXT,
                image_filename TEXT,
                created_at TEXT NOT NULL,
                FOREIGN KEY (order_number)
                    REFERENCES orders(order_number)
                    ON DELETE SET NULL
            )
        """)


init_db()


# =========================================================
# GENERAL HELPERS
# =========================================================

def current_timestamp():
    return datetime.now(timezone.utc).isoformat()


def allowed_file(filename):
    return (
        "." in filename
        and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS
    )


def generate_order_number():
    """Generate a unique GreenNest order number."""

    year = datetime.now().year

    with get_db() as db:
        for _ in range(100):
            number = f"GN-{year}-{secrets.randbelow(9000) + 1000}"

            exists = db.execute(
                "SELECT id FROM orders WHERE order_number = ?",
                (number,)
            ).fetchone()

            if not exists:
                return number

    raise RuntimeError("Could not generate a unique order number.")


def calculate_order_status(created_at):
    """
    Packaging: first 20 seconds
    Shipping: next 20 seconds
    Delivered: after 40 seconds

    Status is calculated from the saved creation timestamp,
    so it remains accurate after refreshes and server restarts.
    """

    try:
        creation_time = datetime.fromisoformat(created_at)

        if creation_time.tzinfo is None:
            creation_time = creation_time.replace(tzinfo=timezone.utc)

        elapsed = (
            datetime.now(timezone.utc) - creation_time
        ).total_seconds()

        if elapsed < 20:
            return "Packaging"

        if elapsed < 40:
            return "Shipping"

        return "Delivered"

    except (ValueError, TypeError):
        return "Packaging"


def order_to_dict(order):
    return {
        "order_number": order["order_number"],
        "items": json.loads(order["items"]),
        "subtotal": order["subtotal"],
        "discount": order["discount"],
        "total": order["total"],
        "created_at": order["created_at"],
        "status": calculate_order_status(order["created_at"])
    }


# =========================================================
# ADMIN AUTHENTICATION
# =========================================================

def admin_required(function):
    @wraps(function)
    def wrapper(*args, **kwargs):

        if not session.get("admin_logged_in"):
            return jsonify({
                "success": False,
                "error": "Unauthorized. Please log in again."
            }), 401

        return function(*args, **kwargs)

    return wrapper


# =========================================================
# WEBSITE PAGES
# =========================================================

@app.route("/")
def home():
    return render_template("index.html")


@app.route("/admin")
def admin_page():
    return render_template("admin.html")


# =========================================================
# PLACE AN ORDER
# =========================================================

@app.route("/api/orders", methods=["POST"])
def place_order():

    data = request.get_json(silent=True) or {}
    items = data.get("items")

    if not isinstance(items, list) or not items:
        return jsonify({
            "success": False,
            "error": "Your cart is empty."
        }), 400

    if len(items) > 50:
        return jsonify({
            "success": False,
            "error": "Too many items in the order."
        }), 400

    clean_items = []
    subtotal = 0

    try:
        for item in items:

            if not isinstance(item, dict):
                raise ValueError("Invalid item.")

            name = str(item.get("name", "")).strip()
            price = float(item.get("price", 0))
            quantity = int(item.get("quantity", 1))

            if not name or len(name) > 150:
                raise ValueError("Invalid product name.")

            if price < 0 or price > 100000:
                raise ValueError("Invalid product price.")

            if quantity < 1 or quantity > 100:
                raise ValueError("Invalid product quantity.")

            if not price < float("inf"):
                raise ValueError("Invalid product price.")

            clean_item = {
                "id": str(item.get("id", ""))[:100],
                "name": name,
                "price": round(price, 2),
                "quantity": quantity
            }

            clean_items.append(clean_item)
            subtotal += price * quantity

    except (ValueError, TypeError, OverflowError):
        return jsonify({
            "success": False,
            "error": "Some cart items contain invalid information."
        }), 400

    subtotal = round(subtotal, 2)

    # Prototype checkout: the entire subtotal is discounted.
    discount = subtotal
    total = 0.00

    order_number = generate_order_number()
    created_at = current_timestamp()

    try:
        with get_db() as db:
            db.execute("""
                INSERT INTO orders (
                    order_number,
                    items,
                    subtotal,
                    discount,
                    total,
                    created_at
                )
                VALUES (?, ?, ?, ?, ?, ?)
            """, (
                order_number,
                json.dumps(clean_items),
                subtotal,
                discount,
                total,
                created_at
            ))

    except sqlite3.Error:
        app.logger.exception("Could not save order.")
        return jsonify({
            "success": False,
            "error": "Your order could not be saved. Please try again."
        }), 500

    return jsonify({
        "success": True,
        "order_number": order_number
    }), 201


# =========================================================
# TRACK AN ORDER
# =========================================================

@app.route("/api/orders/<order_number>", methods=["GET"])
def track_order(order_number):

    with get_db() as db:
        order = db.execute("""
            SELECT *
            FROM orders
            WHERE order_number = ?
        """, (order_number.upper(),)).fetchone()

    if not order:
        return jsonify({
            "success": False,
            "error": "We couldn't find an order with that number."
        }), 404

    return jsonify(order_to_dict(order))


# =========================================================
# PLANT DOCTOR / FEEDBACK FORM
# =========================================================

@app.route("/api/plant-doctor", methods=["POST"])
def submit_plant_report():

    order_number = request.form.get(
        "order_number", ""
    ).strip().upper()

    issue_type = request.form.get(
        "issue_type", ""
    ).strip()

    notes = request.form.get(
        "notes", ""
    ).strip()

    if not issue_type:
        return jsonify({
            "success": False,
            "error": "Please select an issue type."
        }), 400

    if len(issue_type) > 100 or len(notes) > 3000:
        return jsonify({
            "success": False,
            "error": "Some form details are too long."
        }), 400

    # Validate the order number only when one was supplied.
    if order_number:
        with get_db() as db:
            order = db.execute("""
                SELECT order_number
                FROM orders
                WHERE order_number = ?
            """, (order_number,)).fetchone()

        if not order:
            return jsonify({
                "success": False,
                "error": "That order number could not be found."
            }), 400

    image_file = request.files.get("image")
    saved_filename = None

    if image_file and image_file.filename:

        if not allowed_file(image_file.filename):
            return jsonify({
                "success": False,
                "error": "Please upload a PNG, JPG, JPEG or WEBP image."
            }), 400

        extension = image_file.filename.rsplit(".", 1)[1].lower()

        safe_name = secure_filename(image_file.filename)
        unique_name = f"{uuid.uuid4().hex}_{safe_name}"

        # Keep the original extension valid and predictable.
        unique_name = f"{uuid.uuid4().hex}.{extension}"

        image_path = os.path.join(UPLOAD_FOLDER, unique_name)

        try:
            image_file.save(image_path)
            saved_filename = unique_name

        except OSError:
            app.logger.exception("Image upload failed.")
            return jsonify({
                "success": False,
                "error": "The image could not be uploaded."
            }), 500

    try:
        with get_db() as db:
            db.execute("""
                INSERT INTO doctor_reports (
                    order_number,
                    issue_type,
                    notes,
                    image_filename,
                    created_at
                )
                VALUES (?, ?, ?, ?, ?)
            """, (
                order_number or None,
                issue_type,
                notes,
                saved_filename,
                current_timestamp()
            ))

    except sqlite3.Error:
        if saved_filename:
            try:
                os.remove(os.path.join(UPLOAD_FOLDER, saved_filename))
            except OSError:
                pass

        app.logger.exception("Could not save Plant Doctor report.")

        return jsonify({
            "success": False,
            "error": "Your report could not be saved. Please try again."
        }), 500

    return jsonify({
        "success": True,
        "message": "Your report has been submitted. Thank you for helping us!"
    }), 201


# =========================================================
# ADMIN LOGIN
# =========================================================

@app.route("/api/admin/login", methods=["POST"])
def admin_login():

    data = request.get_json(silent=True) or {}

    username = str(data.get("username", ""))
    password = str(data.get("password", ""))

    if (
        secrets.compare_digest(username, ADMIN_USERNAME)
        and secrets.compare_digest(password, ADMIN_PASSWORD)
    ):
        session.clear()
        session["admin_logged_in"] = True

        return jsonify({
            "success": True,
            "message": "Login successful."
        })

    return jsonify({
        "success": False,
        "error": "Incorrect username or password."
    }), 401


# =========================================================
# ADMIN: GET ALL ORDERS
# =========================================================

@app.route("/api/admin/orders", methods=["GET"])
@admin_required
def admin_get_orders():

    with get_db() as db:
        orders = db.execute("""
            SELECT *
            FROM orders
            ORDER BY id DESC
        """).fetchall()

    return jsonify({
        "success": True,
        "orders": [order_to_dict(order) for order in orders]
    })


# =========================================================
# ADMIN: DELETE AN ORDER
# =========================================================

@app.route(
    "/api/admin/orders/<order_number>",
    methods=["DELETE"]
)
@admin_required
def admin_delete_order(order_number):

    with get_db() as db:

        order = db.execute("""
            SELECT order_number
            FROM orders
            WHERE order_number = ?
        """, (order_number.upper(),)).fetchone()

        if not order:
            return jsonify({
                "success": False,
                "error": "Order not found."
            }), 404

        db.execute("""
            DELETE FROM orders
            WHERE order_number = ?
        """, (order_number.upper(),))

    return jsonify({
        "success": True,
        "message": "Order deleted successfully."
    })


# =========================================================
# ADMIN: LOGOUT
# =========================================================

@app.route("/api/admin/logout", methods=["POST"])
@admin_required
def admin_logout():

    session.clear()

    return jsonify({
        "success": True,
        "message": "Logged out successfully."
    })


# =========================================================
# ERROR HANDLERS
# =========================================================

@app.errorhandler(413)
def file_too_large(error):
    return jsonify({
        "success": False,
        "error": "The uploaded file is too large. Maximum size is 6 MB."
    }), 413


@app.errorhandler(404)
def page_not_found(error):
    if request.path.startswith("/api/"):
        return jsonify({
            "success": False,
            "error": "The requested API endpoint was not found."
        }), 404

    return "Page not found.", 404


# =========================================================
# RUN APPLICATION
# =========================================================

if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=5000,
        debug=True
    )
