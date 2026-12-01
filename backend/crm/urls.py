from django.urls import path

from . import views

urlpatterns = [
    path("customers/", views.CustomerListCreate.as_view()),
    path("customers/<str:pk>/", views.CustomerDetail.as_view()),
    path("leads/", views.LeadListCreate.as_view()),
    path("leads/<str:pk>/", views.LeadDetail.as_view()),
    path("leads/<str:pk>/convert/", views.LeadConvert.as_view()),
]