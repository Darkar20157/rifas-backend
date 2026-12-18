const functions = require("firebase-functions");
const admin = require("firebase-admin");
const cors = require("cors")({ origin: true }); // CORS abierto

admin.initializeApp();
const db = admin.firestore();

// 🔧 Helper: convierte Timestamp de Firestore a fecha legible
function formatTimestamp(ts) {
    if (!ts || !ts.toDate) return null;
    const date = ts.toDate();
    return date.toLocaleString("es-CO", {
        timeZone: "America/Bogota",
        hour12: false,
    });
}

// 🟢 Reservar una boleta
exports.reserveTicket = functions.https.onRequest((req, res) => {
    cors(req, res, async () => {
        try {
            if (req.method !== "POST") return res.status(405).send("Método no permitido");

            const { number, name, phone } = req.body;
            if (!number || !name || !phone) {
                return res.status(400).json({ error: "Faltan campos requeridos" });
            }

            const id = number.toString().padStart(3, "0");
            const ticketRef = db.collection("tickets").doc(id);
            const doc = await ticketRef.get();

            if (doc.exists && doc.data().status !== "available") {
                return res.status(400).json({ error: "Ticket no disponible" });
            }

            const timestamp = admin.firestore.Timestamp.now();

            await ticketRef.set({
                number: id,
                status: "pending",
                name,
                phone,
                timestamp,
            });

            // Devuelve el ticket con la fecha formateada
            res.status(200).json({
                success: true,
                ticket: {
                    number: id,
                    name,
                    phone,
                    status: "pending",
                    timestamp: formatTimestamp(timestamp),
                },
            });
        } catch (error) {
            console.error("Error reservando ticket:", error);
            res.status(500).json({ error: error.message });
        }
    });
});

// 🟡 Confirmar una boleta (admin)
exports.confirmTicket = functions.https.onRequest((req, res) => {
    cors(req, res, async () => {
        try {
            if (req.method !== "POST") return res.status(405).send("Método no permitido");

            const { number } = req.body;
            if (!number) return res.status(400).json({ error: "Número requerido" });

            const id = number.toString().padStart(3, "0");
            const ticketRef = db.collection("tickets").doc(id);

            await ticketRef.update({ status: "sold" });

            res.status(200).json({ success: true });
        } catch (error) {
            console.error("Error confirmando ticket:", error);
            res.status(500).json({ error: error.message });
        }
    });
});

// 🔴 Rechazar una boleta (admin)
exports.rejectTicket = functions.https.onRequest((req, res) => {
    cors(req, res, async () => {
        try {
            if (req.method !== "POST") return res.status(405).send("Método no permitido");

            const { number } = req.body;
            if (!number) return res.status(400).json({ error: "Número requerido" });

            const id = number.toString().padStart(3, "0");
            const ticketRef = db.collection("tickets").doc(id);

            await ticketRef.update({
                status: "available",
                name: null,
                phone: null,
                timestamp: null,
            });

            res.status(200).json({ success: true });
        } catch (error) {
            console.error("Error rechazando ticket:", error);
            res.status(500).json({ error: error.message });
        }
    });
});

// 📊 Obtener estadísticas
exports.getStats = functions.https.onRequest((req, res) => {
    cors(req, res, async () => {
        try {
            const snapshot = await db.collection("tickets").get();
            const tickets = snapshot.docs.map(doc => doc.data());

            const stats = {
                total: tickets.length,
                available: tickets.filter(t => t.status === "available").length,
                pending: tickets.filter(t => t.status === "pending").length,
                sold: tickets.filter(t => t.status === "sold").length,
            };

            res.status(200).json(stats);
        } catch (error) {
            console.error("Error obteniendo estadísticas:", error);
            res.status(500).json({ error: error.message });
        }
    });
});

// 🧾 Obtener todos los tickets (con fecha formateada)
exports.getTickets = functions.https.onRequest((req, res) => {
    cors(req, res, async () => {
        try {
            const snapshot = await db.collection("tickets").get();
            const tickets = snapshot.docs.map(doc => {
                const data = doc.data();
                return {
                    ...data,
                    timestamp: formatTimestamp(data.timestamp),
                };
            });

            res.status(200).json(tickets);
        } catch (error) {
            console.error("Error obteniendo tickets:", error);
            res.status(500).json({ error: error.message });
        }
    });
});

// 🧩 Inicializar los tickets de 000 a 999 (solo manual)
exports.initTickets = functions.https.onRequest((req, res) => {
    cors(req, res, async () => {
        try {
            const batch = db.batch();
            for (let i = 0; i <= 999; i++) {
                const id = i.toString().padStart(3, "0");
                const ref = db.collection("tickets").doc(id);
                batch.set(ref, {
                    number: id,
                    status: "available",
                    name: null,
                    phone: null,
                    timestamp: null,
                });
            }
            await batch.commit();
            res.status(200).send("Tickets inicializados correctamente");
        } catch (error) {
            console.error("Error inicializando tickets:", error);
            res.status(500).send(error.message);
        }
    });
});
