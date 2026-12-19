FROM python:3.12-slim@sha256:5b5fe805d367f8f5a359ded6ab2652b7f9a206453ee6ee789c0045ba6ec15016
RUN sed -i 's|http://deb.debian.org|https://deb.debian.org|g' /etc/apt/sources.list.d/debian.sources && apt-get update && apt-get install -y --no-install-recommends blender python3-numpy && rm -rf /var/lib/apt/lists/*
ENV HOME=/tmp
WORKDIR /src
ENTRYPOINT ["blender","-t","2","--background","--factory-startup","--python-exit-code","1","--python","assets/blender/export.py"]
