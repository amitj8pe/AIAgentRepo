FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd --create-home appuser
COPY food_agent food_agent
COPY static static
COPY data data
USER appuser
EXPOSE 8000
CMD ["uvicorn","food_agent.main:app","--host","0.0.0.0","--port","8000"]
