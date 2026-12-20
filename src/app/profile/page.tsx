
"use client";

import { useState } from "react";

export default function ProfilePage() {
  const [name, setName] = useState("Kevin");
  const [username, setUsername] = useState("kevin");
  const [bio, setBio] = useState("Making memories and meeting new people ✌️");
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState("Posts");

  return (
    <main style={{
      minHeight: "100vh",
      background: "#f7f8fc",
      color: "#171923",
      padding: "40px 20px",
      fontFamily: "Arial, sans-serif"
    }}>
      <div style={{
        maxWidth: "850px",
        margin: "auto",
        background: "white",
        borderRadius: "22px",
        padding: "35px",
        boxShadow: "0 5px 30px rgba(0,0,0,0.05)"
      }}>
        <h2 style={{ color: "#635bff" }}>highfive ✋</h2>

        <div style={{
          display: "flex",
          alignItems: "center",
          gap: "25px",
          flexWrap: "wrap",
          marginTop: "35px"
        }}>
          <div style={{
            width: "110px",
            height: "110px",
            borderRadius: "50%",
            background: "linear-gradient(135deg,#8175ff,#c084fc)",
            display: "grid",
            placeItems: "center",
            color: "white",
            fontSize: "40px",
            fontWeight: "bold"
          }}>
            {name.charAt(0).toUpperCase()}
          </div>

          <div style={{ flex: 1 }}>
            <h1 style={{ margin: "0 0 5px" }}>{name}</h1>
            <p style={{ color: "#777", margin: 0 }}>@{username}</p>
            <p>{bio}</p>

            <button
              onClick={() => setEditing(true)}
              style={{
                background: "#635bff",
                color: "white",
                border: "none",
                padding: "11px 22px",
                borderRadius: "10px",
                cursor: "pointer",
                fontWeight: "bold"
              }}
            >
              Edit Profile
            </button>
          </div>
        </div>

        <div style={{
          display: "flex",
          justifyContent: "space-around",
          borderTop: "1px solid #eee",
          borderBottom: "1px solid #eee",
          padding: "22px 0",
          marginTop: "35px",
          textAlign: "center"
        }}>
          <div><strong>12</strong><p>Posts</p></div>
          <div><strong>248</strong><p>Followers</p></div>
          <div><strong>180</strong><p>Following</p></div>
        </div>

        <div style={{
          display: "flex",
          gap: "30px",
          marginTop: "25px",
          borderBottom: "1px solid #eee"
        }}>
          {["Posts", "About"].map((item) => (
            <button
              key={item}
              onClick={() => setTab(item)}
              style={{
                padding: "12px 5px",
                border: "none",
                borderBottom: tab === item
                  ? "3px solid #635bff"
                  : "3px solid transparent",
                background: "white",
                color: tab === item ? "#635bff" : "#777",
                cursor: "pointer",
                fontWeight: "bold"
              }}
            >
              {item}
            </button>
          ))}
        </div>

        {tab === "Posts" ? (
          <div style={{
            padding: "45px 10px",
            textAlign: "center",
            color: "#888"
          }}>
            <div style={{ fontSize: "45px" }}>📸</div>
            <h3>Your posts will appear here</h3>
            <p>Start sharing your Highfive moments!</p>
          </div>
        ) : (
          <div style={{ padding: "30px 5px" }}>
            <h3>About {name}</h3>
            <p>{bio}</p>
            <p>Username: @{username}</p>
          </div>
        )}

        {editing && (
          <div style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.5)",
            display: "grid",
            placeItems: "center",
            padding: "20px",
            zIndex: 10
          }}>
            <div style={{
              background: "white",
              padding: "30px",
              borderRadius: "18px",
              width: "100%",
              maxWidth: "400px",
              boxSizing: "border-box"
            }}>
              <h2>Edit Profile</h2>

              <label>Name</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                style={inputStyle}
              />

              <label>Username</label>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                style={inputStyle}
              />

              <label>Bio</label>
              <textarea
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                style={{ ...inputStyle, height: "80px" }}
              />

              <button
                onClick={() => setEditing(false)}
                style={buttonStyle}
              >
                Save Changes
              </button>

              <button
                onClick={() => setEditing(false)}
                style={{
                  ...buttonStyle,
                  background: "#eee",
                  color: "#333",
                  marginTop: "10px"
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

const inputStyle = {
  display: "block",
  width: "100%",
  boxSizing: "border-box" as const,
  padding: "12px",
  margin: "8px 0 18px",
  border: "1px solid #ddd",
  borderRadius: "8px",
  fontSize: "15px"
};

const buttonStyle = {
  width: "100%",
  padding: "12px",
  background: "#635bff",
  color: "white",
  border: "none",
  borderRadius: "9px",
  cursor: "pointer",
  fontWeight: "bold" as const
};
