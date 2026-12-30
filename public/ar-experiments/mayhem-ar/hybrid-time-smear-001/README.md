# Hybrid Time Smear 1.0

Separate AR Suite experiment; original Time Smear is unchanged.

- Open this app on both phones using Android Chrome. The viewer creates an invitation on the same Wi-Fi/hotspot. Share it to the capture phone, accept it, then share the response back and paste it into the **original** viewer tab. Keep both tabs open.
- On the capture phone select Front or Rear and explicitly enable the camera. Record locally, or allow the viewer to start the 4/10/20-second capture or live trail while the camera is enabled. A 3-second empty-background countdown precedes recording. The capture phone can stop at any time or disconnect, which stops its camera.
- On the viewer start immersive AR, aim at a tracked surface and tap Place trail when the circle appears. Adjust height, scale, effects and shape in Options, or hide the menu. The view is spatially anchored to the chosen local scene; two phones do not share a calibrated spatial coordinate system. Time Smear is a stack of motion-image slices, not multi-camera photogrammetry or measured depth.
- Data must travel directly using WebRTC host ICE candidates and an encrypted ordered data channel. No TURN relay, STUN server, cloud video store, audio, account, analytics, or persistent recording. The pairing link contains connection metadata, not camera frames. Isolated/filtered Wi-Fi can prevent direct connectivity. Use a phone hotspot if needed. Only share the ephemeral pairing links with the intended other phone. Disconnect ends that pairing; opening another session clears the old connection.
- The other phone receives JPEG samples after capture starts, including a background frame for movement masking. 360-pixel longest edge and 40-slice bounded trail. Temporary in-memory imagery is discarded on tab close. The viewer can keep its last trail after the source disconnects; Clear removes it.

Current verification: static syntax and mocked two-endpoint protocol (including 40 ordered frames, live/stop and explicit camera enable). Real LAN ICE, phone camera and physical immersive AR need device verification. Browser shader and published route checks are separate.
