FROM nginx:1.27-alpine

RUN rm -rf /usr/share/nginx/html/*
COPY nginx.conf.template /etc/nginx/templates/default.conf.template

COPY index.html /usr/share/nginx/html/
COPY presentation.html /usr/share/nginx/html/
COPY presentation.css /usr/share/nginx/html/
COPY presentation-player.js /usr/share/nginx/html/
COPY presentation-data.js /usr/share/nginx/html/
COPY media /usr/share/nginx/html/media
COPY thumbnails /usr/share/nginx/html/thumbnails

ENV PORT=8080
EXPOSE 8080

CMD ["nginx", "-g", "daemon off;"]
