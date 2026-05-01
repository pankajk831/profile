import express from "express";
import http from "http";
import { Server } from "socket.io";
import cors from "cors";
import mongoose from "mongoose";

const app = express();
app.use(cors());

const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: "*" },
});

// ✅ Mongo connect
mongoose.connect("mongodb://127.0.0.1:27017/chatApp")
  .then(() => console.log("MongoDB Connected"))
  .catch(err => console.log(err));

// ✅ Message Schema
const MessageSchema = new mongoose.Schema({
  from: String,
  to: String,
  message: String,
  createdAt: {
    type: Date,
    default: Date.now
  }
});

const Message = mongoose.model("Message", MessageSchema);

let users = {};

io.on("connection", (socket) => {
  console.log("User connected:", socket.id);

  // JOIN
  socket.on("join", (username) => {
    users[socket.id] = username;
    io.emit("users", Object.values(users));
  });

  // ✅ LOAD OLD CHAT
  socket.on("loadMessages", async ({ user1, user2 }) => {
    const messages = await Message.find({
      $or: [
        { from: user1, to: user2 },
        { from: user2, to: user1 }
      ]
    }).sort({ createdAt: 1 });

    socket.emit("chatHistory", messages);
  });

  // ✅ PRIVATE MESSAGE
  socket.on("privateMessage", async ({ to, message }) => {
    const fromUser = users[socket.id];

    const data = { from: fromUser, to, message };

    // ✅ SAVE TO DB
    await Message.create(data);

    // send to receiver
    const targetSocket = Object.keys(users).find(
      (id) => users[id] === to
    );

    if (targetSocket) {
      io.to(targetSocket).emit("receivePrivate", data);
    }

    // send to sender
    socket.emit("receivePrivate", data);
  });

  // DISCONNECT
  socket.on("disconnect", () => {
    delete users[socket.id];
    io.emit("users", Object.values(users));
  });
});

server.listen(5000, () =>
  console.log("🚀 Server running on port 5000")
);