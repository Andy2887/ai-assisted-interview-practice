from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Event, Registration
from .serializers import EventSerializer, RegistrationSerializer


class MeView(APIView):
    def get(self, request):
        return Response({"id": request.user.id, "username": request.user.username})


class EventListView(generics.ListAPIView):
    serializer_class = EventSerializer

    def get_queryset(self):
        return Event.objects.filter(starts_at__gte=timezone.now()).order_by("starts_at")


class EventDetailView(generics.RetrieveAPIView):
    serializer_class = EventSerializer
    queryset = Event.objects.all()


class EventRegisterView(APIView):
    def post(self, request, pk):
        event = get_object_or_404(Event, pk=pk)

        if event.starts_at <= timezone.now():
            return Response(
                {"detail": "This event has already started."}, status=status.HTTP_400_BAD_REQUEST
            )
        if event.registrations.filter(user=request.user).exists():
            return Response(
                {"detail": "You are already registered for this event."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if event.registrations.count() >= event.capacity:
            return Response({"detail": "This event is full."}, status=status.HTTP_400_BAD_REQUEST)

        registration = Registration.objects.create(
            event=event, user=request.user, status=Registration.Status.CONFIRMED
        )
        return Response(RegistrationSerializer(registration).data, status=status.HTTP_201_CREATED)


class MyRegistrationListView(generics.ListAPIView):
    serializer_class = RegistrationSerializer

    def get_queryset(self):
        return (
            Registration.objects.filter(user=self.request.user)
            .select_related("event")
            .order_by("event__starts_at")
        )


class RegistrationCancelView(APIView):
    def post(self, request, pk):
        registration = get_object_or_404(
            Registration.objects.select_related("event"), pk=pk, user=request.user
        )
        if registration.status == Registration.Status.CANCELLED:
            return Response(
                {"detail": "This registration is already cancelled."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        registration.status = Registration.Status.CANCELLED
        registration.cancelled_at = timezone.now()
        registration.save(update_fields=["status", "cancelled_at"])

        # TODO: waitlist promotion (see PROBLEM.md, Part 3).

        return Response(RegistrationSerializer(registration).data)
