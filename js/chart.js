function drawChart(canvas, view) {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  const context = canvas.getContext("2d");
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);

  const metresPerLat = 111320;
  const metresPerLon = 111320 * Math.cos((view.centre.lat * Math.PI) / 180);
  const scale = Math.min(width, height) / view.span;
  const anchorX = width * (view.anchorX === undefined ? 0.5 : view.anchorX);
  const anchorY = height * (view.anchorY === undefined ? 0.5 : view.anchorY) + (view.offsetY || 0);
  const place = (point) => [
    anchorX + (point.lon - view.centre.lon) * metresPerLon * scale,
    anchorY - (point.lat - view.centre.lat) * metresPerLat * scale,
  ];

  view.zones.forEach((zone) => {
    context.beginPath();
    if (zone.ring) {
      zone.ring.forEach(([lon, lat], i) => {
        const [x, y] = place({ lon, lat });
        if (i === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      });
      context.closePath();
    } else {
      const [x, y] = place(zone.centre);
      context.arc(x, y, zone.radius * scale, 0, Math.PI * 2);
    }
    context.fillStyle = view.fill;
    context.fill();
    context.lineWidth = 1.5;
    context.strokeStyle = view.stroke;
    context.stroke();
    if (view.labels) {
      const points = zone.ring || [[zone.centre.lon, zone.centre.lat]];
      const lons = points.map((point) => point[0]);
      const lats = points.map((point) => point[1]);
      const [x, y] = place({ lon: (Math.min(...lons) + Math.max(...lons)) / 2, lat: Math.min(...lats) });
      context.fillStyle = view.ink;
      context.font = "700 15px 'DM Sans', sans-serif";
      context.textAlign = "center";
      context.fillText(zone.short || zone.name, x, y + 24);
    }
  });

  if (view.trail && view.trail.length > 1) {
    context.beginPath();
    view.trail.forEach((point, i) => {
      const [x, y] = place(point);
      if (i === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.lineWidth = 2;
    context.strokeStyle = view.ink;
    context.stroke();
  }

  if (view.boat) {
    const [x, y] = place(view.boat);
    context.beginPath();
    context.arc(x, y, 7, 0, Math.PI * 2);
    context.fillStyle = view.ink;
    context.fill();
  }

  if (view.bar) {
    const length = view.bar * scale;
    const x = width - 24 - length;
    const y = view.barY || height - 26;
    context.strokeStyle = view.ink;
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + length, y);
    context.stroke();
    context.fillStyle = view.ink;
    context.font = "500 13px 'DM Sans', sans-serif";
    context.textAlign = "right";
    context.fillText(view.barLabel, x + length, y - 8);
  }
}
