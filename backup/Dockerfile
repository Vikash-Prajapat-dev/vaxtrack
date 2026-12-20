FROM postgres:16-alpine
RUN apk add --no-cache openssl tzdata
COPY backup.sh restore.sh /usr/local/bin/
RUN sed -i 's/\r$//' /usr/local/bin/*.sh && chmod +x /usr/local/bin/*.sh
ENV TZ=Asia/Kolkata
ENTRYPOINT []
CMD ["backup.sh"]
